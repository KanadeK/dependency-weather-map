import { z } from 'zod';

import type { MetadataMap, PackageMetadata, PackageNode } from '../core/model';
import type { AdapterWarning, MetadataAdapterResult } from './types';
import { sanitizeExternalUrl } from './url';

const npmResponseSchema = z
  .object({
    'dist-tags': z
      .object({ latest: z.string().min(1).optional() })
      .passthrough()
      .optional(),
    time: z.record(z.string(), z.string()).optional(),
    maintainers: z.array(z.unknown()).optional(),
    repository: z
      .union([z.string(), z.object({ url: z.string().optional() }).passthrough()])
      .optional(),
  })
  .passthrough();

function repositoryUrl(value: unknown): string | null {
  if (typeof value === 'string') {
    return sanitizeExternalUrl(value);
  }
  if (typeof value === 'object' && value !== null && 'url' in value) {
    const url = (value as { url?: unknown }).url;
    return typeof url === 'string' ? sanitizeExternalUrl(url) : null;
  }
  return null;
}

function validDates(time: Record<string, string>): Date[] {
  return Object.entries(time)
    .filter(([key]) => key !== 'created' && key !== 'modified')
    .map(([, value]) => new Date(value))
    .filter((date) => Number.isFinite(date.getTime()));
}

function releasesSince(dates: Date[], now: Date, days: number): number {
  const cutoff = now.getTime() - days * 86_400_000;
  return dates.filter((date) => date.getTime() >= cutoff && date.getTime() <= now.getTime()).length;
}

function warning(
  packageNode: PackageNode,
  code: AdapterWarning['code'],
  message: string,
): AdapterWarning {
  return {
    adapter: 'npm',
    packageId: packageNode.id,
    packageName: packageNode.name,
    code,
    message,
  };
}

export interface NpmAdapterOptions {
  now: Date;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
}

interface NpmPackageResult {
  packageNode: PackageNode;
  metadata: PackageMetadata | null;
  warning: AdapterWarning | null;
}

async function fetchPackage(
  packageNode: PackageNode,
  options: NpmAdapterOptions,
): Promise<NpmPackageResult> {
  const fetcher = options.fetcher ?? fetch;
  let response: Response;
  try {
    const request: RequestInit = {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'dependency-weather-map/0.1.0',
      },
      ...(options.signal ? { signal: options.signal } : {}),
    };
    response = await fetcher(
      `https://registry.npmjs.org/${encodeURIComponent(packageNode.name)}`,
      request,
    );
  } catch {
    return {
      packageNode,
      metadata: null,
      warning: warning(packageNode, 'NETWORK_ERROR', 'The npm registry request failed.'),
    };
  }

  if (!response.ok) {
    return {
      packageNode,
      metadata: null,
      warning: warning(
        packageNode,
        'HTTP_ERROR',
        `The npm registry returned HTTP ${response.status}.`,
      ),
    };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(await response.text()) as unknown;
  } catch {
    return {
      packageNode,
      metadata: null,
      warning: warning(packageNode, 'INVALID_RESPONSE', 'The npm response was not valid JSON.'),
    };
  }

  const parsed = npmResponseSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      packageNode,
      metadata: null,
      warning: warning(
        packageNode,
        'INVALID_RESPONSE',
        'The npm response did not match the expected metadata shape.',
      ),
    };
  }

  const time = parsed.data.time ?? {};
  const releaseDates = validDates(time);
  const lastRelease =
    releaseDates.length === 0
      ? null
      : new Date(Math.max(...releaseDates.map((date) => date.getTime()))).toISOString();
  const modified = time.modified ? new Date(time.modified) : null;
  const lastActivityAt =
    modified && Number.isFinite(modified.getTime()) ? modified.toISOString() : lastRelease;

  return {
    packageNode,
    warning: null,
    metadata: {
      source: 'npm',
      observedAt: options.now.toISOString(),
      latestVersion: parsed.data['dist-tags']?.latest ?? null,
      lastReleaseAt: lastRelease,
      lastActivityAt,
      releasesLast90Days: releasesSince(releaseDates, options.now, 90),
      releasesLast365Days: releasesSince(releaseDates, options.now, 365),
      maintainerCount: parsed.data.maintainers?.length ?? null,
      repositoryUrl: repositoryUrl(parsed.data.repository),
      archived: null,
    },
  };
}

export async function fetchNpmMetadata(
  packages: PackageNode[],
  options: NpmAdapterOptions,
): Promise<MetadataAdapterResult> {
  const candidates = packages
    .filter((packageNode) => packageNode.kind !== 'root')
    .sort((left, right) => left.id.localeCompare(right.id));
  const results = await Promise.all(
    candidates.map((packageNode) => fetchPackage(packageNode, options)),
  );
  const metadata: MetadataMap = {};
  const warnings: AdapterWarning[] = [];

  for (const result of results) {
    if (result.metadata) {
      metadata[result.packageNode.id] = result.metadata;
    }
    if (result.warning) {
      warnings.push(result.warning);
    }
  }

  return { metadata, warnings };
}
