import semver from 'semver';
import { parse as parseYaml } from 'yaml';

import {
  ecosystemSnapshotSchema,
  type DependencyKind,
  type EcosystemSnapshot,
  type LockfileSource,
  type PackageNode,
} from './model';

type ParseErrorCode =
  | 'INVALID_JSON'
  | 'INVALID_YAML'
  | 'INVALID_LOCKFILE'
  | 'UNSUPPORTED_INPUT'
  | 'UNSUPPORTED_REQUIREMENT';

export class LockfileParseError extends Error {
  readonly code: ParseErrorCode;

  constructor(code: ParseErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'LockfileParseError';
    this.code = code;
  }
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): UnknownRecord {
  return isRecord(value) ? value : {};
}

function asStringRecord(value: unknown): Record<string, unknown> {
  return asRecord(value);
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function packageId(name: string, version: string | null): string {
  return `pkg:${name}@${version ?? 'unknown'}`;
}

function baseName(fileName: string): string {
  return fileName.split(/[\\/]/).filter(Boolean).at(-1) ?? fileName;
}

function rootId(name: string, version: string | null): string {
  return `root:${name}@${version ?? 'workspace'}`;
}

function normalizePackageName(name: string): string {
  return name.trim().toLowerCase().replace(/[_.]+/g, '-');
}

function resolveVersionReference(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }

  if (isRecord(value)) {
    return stringValue(value.version) ?? stringValue(value.specifier);
  }

  return null;
}

function stripPnpmPeerSuffix(reference: string): string {
  return reference.replace(/\([^)]*\)/g, '');
}

function chooseCandidate(
  candidates: PackageNode[],
  name: string,
  reference: string | null,
): PackageNode | null {
  const matches = candidates
    .filter((candidate) => candidate.name === name)
    .sort((left, right) => left.id.localeCompare(right.id));

  if (matches.length === 0) {
    return null;
  }

  if (reference) {
    const cleanedReference = stripPnpmPeerSuffix(reference)
      .replace(/^npm:/, '')
      .replace(/^workspace:/, '');
    const exact = matches.find((candidate) => candidate.version === cleanedReference);
    if (exact) {
      return exact;
    }

    const validRange = semver.validRange(cleanedReference);
    if (validRange) {
      const satisfying = matches.find(
        (candidate) =>
          candidate.version !== null &&
          semver.valid(candidate.version) !== null &&
          semver.satisfies(candidate.version, validRange),
      );
      if (satisfying) {
        return satisfying;
      }
    }
  }

  return matches[0] ?? null;
}

function rootDependencyGroups(root: UnknownRecord): Array<[DependencyKind, UnknownRecord]> {
  return [
    ['production', asStringRecord(root.dependencies)],
    ['development', asStringRecord(root.devDependencies)],
    ['optional', asStringRecord(root.optionalDependencies)],
  ];
}

function nameFromNodeModulesPath(lockPath: string): string | null {
  const marker = 'node_modules/';
  const markerIndex = lockPath.lastIndexOf(marker);
  if (markerIndex < 0) {
    return null;
  }

  const suffix = lockPath.slice(markerIndex + marker.length);
  const segments = suffix.split('/');
  if (segments[0]?.startsWith('@') && segments[1]) {
    return `${segments[0]}/${segments[1]}`;
  }

  return segments[0] || null;
}

function parsePackageLock(fileName: string, content: string): EcosystemSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new LockfileParseError('INVALID_JSON', `Could not parse ${fileName} as JSON.`, {
      cause: error,
    });
  }

  if (!isRecord(parsed)) {
    throw new LockfileParseError('INVALID_LOCKFILE', `${fileName} must contain a JSON object.`);
  }

  const packageEntries = asStringRecord(parsed.packages);
  const rootEntry = asRecord(packageEntries['']);
  const projectName = stringValue(rootEntry.name) ?? stringValue(parsed.name) ?? 'npm-project';
  const projectVersion = stringValue(rootEntry.version) ?? stringValue(parsed.version);
  const rootPackageId = rootId(projectName, projectVersion);
  const nodesById = new Map<string, PackageNode>();
  const rawById = new Map<string, UnknownRecord>();
  const directKinds = new Map<string, DependencyKind>();

  for (const [kind, group] of rootDependencyGroups(rootEntry)) {
    for (const name of Object.keys(group)) {
      if (!directKinds.has(name)) {
        directKinds.set(name, kind);
      }
    }
  }

  for (const [lockPath, rawValue] of Object.entries(packageEntries)) {
    if (lockPath === '') {
      continue;
    }

    const raw = asRecord(rawValue);
    const name = stringValue(raw.name) ?? nameFromNodeModulesPath(lockPath);
    if (!name) {
      continue;
    }

    const version = stringValue(raw.version);
    const id = packageId(name, version);
    const existing = nodesById.get(id);
    const kind = directKinds.get(name) ?? 'transitive';
    const node: PackageNode = existing ?? {
      id,
      name,
      version,
      direct: directKinds.has(name),
      kind,
      dependencies: [],
    };

    if (!existing) {
      nodesById.set(id, node);
      rawById.set(id, raw);
    }
  }

  const legacyDependencies = asStringRecord(parsed.dependencies);
  const visitLegacyDependency = (
    name: string,
    rawValue: unknown,
    parentId: string,
    kind: DependencyKind,
  ): string | null => {
    const raw = asRecord(rawValue);
    const version = stringValue(raw.version);
    const id = packageId(name, version);
    let node = nodesById.get(id);

    if (!node) {
      node = {
        id,
        name,
        version,
        direct: parentId === rootPackageId,
        kind: parentId === rootPackageId ? kind : 'transitive',
        dependencies: [],
      };
      nodesById.set(id, node);
      rawById.set(id, raw);
    }

    const nested = asStringRecord(raw.dependencies);
    for (const [childName, childRaw] of Object.entries(nested)) {
      const childId = visitLegacyDependency(childName, childRaw, id, 'transitive');
      if (childId) {
        node.dependencies = sortedUnique([...node.dependencies, childId]);
      }
    }

    return id;
  };

  if (nodesById.size === 0 && Object.keys(legacyDependencies).length > 0) {
    for (const [name, value] of Object.entries(legacyDependencies)) {
      const kind = directKinds.get(name) ?? 'production';
      visitLegacyDependency(name, value, rootPackageId, kind);
    }
  }

  const candidates = [...nodesById.values()];
  for (const node of candidates) {
    const raw = rawById.get(node.id) ?? {};
    const dependencyNames = {
      ...asStringRecord(raw.dependencies),
      ...asStringRecord(raw.optionalDependencies),
    };
    const resolved = Object.entries(dependencyNames)
      .map(([name, reference]) =>
        chooseCandidate(candidates, name, resolveVersionReference(reference)),
      )
      .filter((candidate): candidate is PackageNode => candidate !== null)
      .map((candidate) => candidate.id);
    node.dependencies = sortedUnique([...node.dependencies, ...resolved]);
  }

  const rootDependencies: string[] = [];
  for (const [, group] of rootDependencyGroups(rootEntry)) {
    for (const [name, reference] of Object.entries(group)) {
      const candidate = chooseCandidate(candidates, name, resolveVersionReference(reference));
      if (candidate) {
        rootDependencies.push(candidate.id);
      }
    }
  }

  if (rootDependencies.length === 0 && Object.keys(legacyDependencies).length > 0) {
    for (const [name, value] of Object.entries(legacyDependencies)) {
      const candidate = chooseCandidate(
        candidates,
        name,
        resolveVersionReference(asRecord(value).version),
      );
      if (candidate) {
        rootDependencies.push(candidate.id);
      }
    }
  }

  const rootNode: PackageNode = {
    id: rootPackageId,
    name: projectName,
    version: projectVersion,
    direct: false,
    kind: 'root',
    dependencies: sortedUnique(rootDependencies),
  };

  return ecosystemSnapshotSchema.parse({
    schemaVersion: '1.0',
    source: 'package-lock',
    sourceFile: baseName(fileName),
    rootId: rootPackageId,
    packages: [rootNode, ...candidates.sort((left, right) => left.id.localeCompare(right.id))],
  });
}

function parsePnpmPackageKey(rawKey: string): { name: string; version: string | null } | null {
  const key = stripPnpmPeerSuffix(rawKey.replace(/^\//, ''));
  const slashVersionMatch = /^(@[^/]+\/[^/]+|[^/]+)\/([^/]+)$/.exec(key);
  if (slashVersionMatch?.[1] && slashVersionMatch[2]) {
    return { name: slashVersionMatch[1], version: slashVersionMatch[2] };
  }

  const separator = key.lastIndexOf('@');
  if (separator <= 0) {
    return null;
  }

  const name = key.slice(0, separator);
  const version = key.slice(separator + 1);
  return name && version ? { name, version } : null;
}

function parsePnpmLock(fileName: string, content: string): EcosystemSnapshot {
  let parsed: unknown;
  try {
    parsed = parseYaml(content);
  } catch (error) {
    throw new LockfileParseError('INVALID_YAML', `Could not parse ${fileName} as YAML.`, {
      cause: error,
    });
  }

  if (!isRecord(parsed)) {
    throw new LockfileParseError('INVALID_LOCKFILE', `${fileName} must contain a YAML mapping.`);
  }

  const importers = asStringRecord(parsed.importers);
  const rootImporter = asRecord(importers['.'] ?? Object.values(importers)[0]);
  const packageEntries = {
    ...asStringRecord(parsed.packages),
    ...asStringRecord(parsed.snapshots),
  };
  const directKinds = new Map<string, DependencyKind>();

  for (const [kind, group] of rootDependencyGroups(rootImporter)) {
    for (const name of Object.keys(group)) {
      if (!directKinds.has(name)) {
        directKinds.set(name, kind);
      }
    }
  }

  const nodesById = new Map<string, PackageNode>();
  const rawById = new Map<string, UnknownRecord>();
  for (const [rawKey, rawValue] of Object.entries(packageEntries)) {
    const parsedKey = parsePnpmPackageKey(rawKey);
    if (!parsedKey) {
      continue;
    }

    const id = packageId(parsedKey.name, parsedKey.version);
    if (!nodesById.has(id)) {
      nodesById.set(id, {
        id,
        name: parsedKey.name,
        version: parsedKey.version,
        direct: directKinds.has(parsedKey.name),
        kind: directKinds.get(parsedKey.name) ?? 'transitive',
        dependencies: [],
      });
    }

    const mergedRaw = {
      ...rawById.get(id),
      ...asRecord(rawValue),
    };
    rawById.set(id, mergedRaw);
  }

  const candidates = [...nodesById.values()];
  for (const node of candidates) {
    const raw = rawById.get(node.id) ?? {};
    const dependencyNames = {
      ...asStringRecord(raw.dependencies),
      ...asStringRecord(raw.optionalDependencies),
    };
    node.dependencies = sortedUnique(
      Object.entries(dependencyNames)
        .map(([name, reference]) =>
          chooseCandidate(candidates, name, resolveVersionReference(reference)),
        )
        .filter((candidate): candidate is PackageNode => candidate !== null)
        .map((candidate) => candidate.id),
    );
  }

  const projectName = stringValue(rootImporter.name) ?? 'pnpm-workspace';
  const projectVersion = stringValue(rootImporter.version);
  const rootPackageId = rootId(projectName, projectVersion);
  const rootDependencies: string[] = [];
  for (const [, group] of rootDependencyGroups(rootImporter)) {
    for (const [name, reference] of Object.entries(group)) {
      const candidate = chooseCandidate(candidates, name, resolveVersionReference(reference));
      if (candidate) {
        rootDependencies.push(candidate.id);
      }
    }
  }

  const rootNode: PackageNode = {
    id: rootPackageId,
    name: projectName,
    version: projectVersion,
    direct: false,
    kind: 'root',
    dependencies: sortedUnique(rootDependencies),
  };

  return ecosystemSnapshotSchema.parse({
    schemaVersion: '1.0',
    source: 'pnpm-lock',
    sourceFile: baseName(fileName),
    rootId: rootPackageId,
    packages: [...candidates.sort((left, right) => left.id.localeCompare(right.id)), rootNode],
  });
}

function parseRequirementLine(line: string): { name: string; version: string | null } | null {
  const withoutComment = line.replace(/\s+#.*$/, '').trim();
  if (!withoutComment) {
    return null;
  }

  if (withoutComment.startsWith('-') || withoutComment.includes(' @ ')) {
    throw new LockfileParseError(
      'UNSUPPORTED_REQUIREMENT',
      `Unsupported requirement entry: ${withoutComment}`,
    );
  }

  const requirement = withoutComment.split(';', 1)[0]?.trim() ?? '';
  const match = /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]+\])?\s*(.*)$/.exec(requirement);
  if (!match?.[1]) {
    throw new LockfileParseError(
      'UNSUPPORTED_REQUIREMENT',
      `Unsupported requirement entry: ${withoutComment}`,
    );
  }

  const name = normalizePackageName(match[1]);
  const specifier = match[2]?.trim() ?? '';
  if (!specifier) {
    return { name, version: null };
  }

  const exact = /^==\s*([A-Za-z0-9][A-Za-z0-9.+_-]*)$/.exec(specifier);
  if (exact?.[1]) {
    return { name, version: exact[1] };
  }

  if (!/^(?:===|==|~=|!=|<=|>=|<|>)/.test(specifier)) {
    throw new LockfileParseError(
      'UNSUPPORTED_REQUIREMENT',
      `Unsupported requirement entry: ${withoutComment}`,
    );
  }

  return { name, version: null };
}

function parseRequirements(fileName: string, content: string): EcosystemSnapshot {
  const packages = new Map<string, PackageNode>();
  for (const line of content.split(/\r?\n/)) {
    const requirement = parseRequirementLine(line);
    if (!requirement) {
      continue;
    }

    const id = packageId(requirement.name, requirement.version);
    packages.set(id, {
      id,
      name: requirement.name,
      version: requirement.version,
      direct: true,
      kind: 'production',
      dependencies: [],
    });
  }

  const projectName = baseName(fileName).replace(/\.(txt|in)$/i, '') || 'requirements';
  const rootPackageId = rootId(projectName, null);
  const dependencyNodes = [...packages.values()].sort((left, right) =>
    left.id.localeCompare(right.id),
  );
  const rootNode: PackageNode = {
    id: rootPackageId,
    name: projectName,
    version: null,
    direct: false,
    kind: 'root',
    dependencies: dependencyNodes.map((item) => item.id),
  };

  return ecosystemSnapshotSchema.parse({
    schemaVersion: '1.0',
    source: 'requirements',
    sourceFile: baseName(fileName),
    rootId: rootPackageId,
    packages: [rootNode, ...dependencyNodes],
  });
}

export function detectLockfileSource(fileName: string): LockfileSource {
  const basename = baseName(fileName).toLowerCase();
  if (basename === 'package-lock.json') {
    return 'package-lock';
  }
  if (basename === 'pnpm-lock.yaml' || basename === 'pnpm-lock.yml') {
    return 'pnpm-lock';
  }
  if (/^requirements[^/]*\.(txt|in)$/.test(basename)) {
    return 'requirements';
  }

  throw new LockfileParseError(
    'UNSUPPORTED_INPUT',
    'Supported inputs are package-lock.json, pnpm-lock.yaml, pnpm-lock.yml, and requirements*.txt or requirements*.in.',
  );
}

export function parseLockfile(fileName: string, content: string): EcosystemSnapshot {
  const source = detectLockfileSource(fileName);
  switch (source) {
    case 'package-lock':
      return parsePackageLock(fileName, content);
    case 'pnpm-lock':
      return parsePnpmLock(fileName, content);
    case 'requirements':
      return parseRequirements(fileName, content);
  }
}
