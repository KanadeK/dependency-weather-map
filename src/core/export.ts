import semver from 'semver';

import { sanitizeExternalUrl } from '../adapters/url';
import type { AnalyzedPackage, EcosystemAnalysis } from './model';
import { APP_VERSION } from './version';

interface CycloneDxProperty {
  name: string;
  value: string;
}

interface CycloneDxComponent {
  type: 'library';
  'bom-ref': string;
  name: string;
  version: string;
  purl: string | null;
  properties: CycloneDxProperty[];
  externalReferences?: Array<{ type: 'vcs'; url: string }>;
}

interface CycloneDxDependency {
  ref: string;
  dependsOn: string[];
}

export interface CycloneDxSbom {
  bomFormat: 'CycloneDX';
  specVersion: '1.6';
  serialNumber: string;
  version: 1;
  metadata: {
    timestamp: string;
    tools: {
      components: Array<{
        type: 'application';
        name: 'Dependency Weather Map';
        version: string;
      }>;
      properties: CycloneDxProperty[];
    };
    component: {
      type: 'application';
      'bom-ref': string;
      name: string;
      version: string;
    };
  };
  components: CycloneDxComponent[];
  dependencies: CycloneDxDependency[];
}

function fnv1a(value: string, seed: number): number {
  let hash = seed >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function hex(value: number): string {
  return value.toString(16).padStart(8, '0');
}

function deterministicUuid(value: string): string {
  const joined = [
    hex(fnv1a(value, 0x811c9dc5)),
    hex(fnv1a(value, 0x9e3779b1)),
    hex(fnv1a(value, 0x85ebca6b)),
    hex(fnv1a(value, 0xc2b2ae35)),
  ].join('');
  return `${joined.slice(0, 8)}-${joined.slice(8, 12)}-5${joined.slice(13, 16)}-a${joined.slice(17, 20)}-${joined.slice(20, 32)}`;
}

function purlFor(node: AnalyzedPackage, source: EcosystemAnalysis['source']): string | null {
  if (!node.version) {
    return null;
  }
  const ecosystem = source === 'requirements' ? 'pypi' : 'npm';
  const encodedName = node.name
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `pkg:${ecosystem}/${encodedName}@${encodeURIComponent(node.version)}`;
}

function componentProperties(node: AnalyzedPackage): CycloneDxProperty[] {
  return [
    { name: 'dependency-weather-map:weather', value: node.score.weather },
    { name: 'dependency-weather-map:own-risk', value: String(node.score.ownRisk) },
    { name: 'dependency-weather-map:exposure-risk', value: String(node.score.exposureRisk) },
    { name: 'dependency-weather-map:criticality', value: String(node.criticality) },
    { name: 'dependency-weather-map:confidence', value: String(node.score.confidence) },
    {
      name: 'dependency-weather-map:missing-data',
      value: node.score.missingData.join(',') || 'none',
    },
  ];
}

export function createCycloneDxSbom(analysis: EcosystemAnalysis): CycloneDxSbom {
  const root = analysis.nodes.find((node) => node.id === analysis.rootId);
  if (!root) {
    throw new Error('Analysis root package is missing.');
  }

  const identity = JSON.stringify({
    source: analysis.source,
    sourceFile: analysis.sourceFile,
    rootId: analysis.rootId,
    nodes: analysis.nodes.map((node) => [node.id, node.version]),
    edges: analysis.edges,
  });

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: `urn:uuid:${deterministicUuid(identity)}`,
    version: 1,
    metadata: {
      timestamp: analysis.generatedAt,
      tools: {
        components: [
          {
            type: 'application',
            name: 'Dependency Weather Map',
            version: APP_VERSION,
          },
        ],
        properties: [
          { name: 'dependency-weather-map:activity-formula', value: analysis.formulas.activity },
          { name: 'dependency-weather-map:risk-formula', value: analysis.formulas.ownRisk },
          {
            name: 'dependency-weather-map:uncertainty-formula',
            value: analysis.formulas.uncertainty,
          },
        ],
      },
      component: {
        type: 'application',
        'bom-ref': root.id,
        name: root.name,
        version: root.version ?? 'unknown',
      },
    },
    components: analysis.nodes
      .filter((node) => node.id !== analysis.rootId)
      .map((node) => {
        const repositoryUrl = sanitizeExternalUrl(node.metadata?.repositoryUrl ?? null);
        return {
          type: 'library',
          'bom-ref': node.id,
          name: node.name,
          version: node.version ?? 'unknown',
          purl: purlFor(node, analysis.source),
          properties: componentProperties(node),
          ...(repositoryUrl
            ? { externalReferences: [{ type: 'vcs' as const, url: repositoryUrl }] }
            : {}),
        };
      }),
    dependencies: analysis.nodes.map((node) => ({
      ref: node.id,
      dependsOn: [...node.dependencies].sort(),
    })),
  };
}

export type UpgradeChangeType = 'major' | 'minor' | 'patch' | 'review' | 'collect-metadata';

export interface UpgradePlanItem {
  packageId: string;
  name: string;
  fromVersion: string | null;
  toVersion: string | null;
  changeType: UpgradeChangeType;
  priority: number;
  estimatedRiskReduction: number;
  confidence: number;
  path: string[];
  reasons: string[];
}

export interface UpgradePlan {
  schemaVersion: '1.0';
  generatedAt: string;
  rootId: string;
  summary: {
    actionCount: number;
    majorUpgradeCount: number;
    metadataGapCount: number;
  };
  items: UpgradePlanItem[];
}

function changeType(node: AnalyzedPackage): UpgradeChangeType | null {
  const latest = node.metadata?.latestVersion ?? null;
  if (!latest) {
    return 'collect-metadata';
  }
  if (!node.version) {
    return 'review';
  }

  const currentSemver = semver.coerce(node.version);
  const latestSemver = semver.coerce(latest);
  if (!currentSemver || !latestSemver) {
    return node.version === latest ? null : 'review';
  }
  if (semver.gte(currentSemver, latestSemver)) {
    return null;
  }
  if (latestSemver.major > currentSemver.major) return 'major';
  if (latestSemver.minor > currentSemver.minor) return 'minor';
  return 'patch';
}

function planItem(analysis: EcosystemAnalysis, node: AnalyzedPackage): UpgradePlanItem | null {
  const type = changeType(node);
  if (!type) {
    return null;
  }
  const path = analysis.criticalPaths.find((candidate) => candidate.targetId === node.id);
  const priority = Math.min(
    100,
    node.score.exposureRisk * 0.55 + node.criticality * 0.3 + (100 - node.score.confidence) * 0.15,
  );
  const estimatedRiskReduction =
    type === 'collect-metadata'
      ? node.score.uncertainty * 0.6
      : node.score.staleness * 0.45 + node.score.breakingChange * 0.55;

  return {
    packageId: node.id,
    name: node.name,
    fromVersion: node.version,
    toVersion: node.metadata?.latestVersion ?? null,
    changeType: type,
    priority: Math.round(priority * 10) / 10,
    estimatedRiskReduction: Math.round(Math.min(100, estimatedRiskReduction) * 10) / 10,
    confidence: node.score.confidence,
    path: path?.packageNames ?? [node.name],
    reasons: [...node.score.factors]
      .sort((left, right) => right.contribution - left.contribution)
      .slice(0, 2)
      .map((factor) => factor.explanation),
  };
}

export function createUpgradePlan(analysis: EcosystemAnalysis): UpgradePlan {
  const items = analysis.nodes
    .filter((node) => node.id !== analysis.rootId)
    .map((node) => planItem(analysis, node))
    .filter((item): item is UpgradePlanItem => item !== null)
    .sort(
      (left, right) =>
        right.priority - left.priority || left.packageId.localeCompare(right.packageId),
    );

  return {
    schemaVersion: '1.0',
    generatedAt: analysis.generatedAt,
    rootId: analysis.rootId,
    summary: {
      actionCount: items.length,
      majorUpgradeCount: items.filter((item) => item.changeType === 'major').length,
      metadataGapCount: items.filter((item) => item.changeType === 'collect-metadata').length,
    },
    items,
  };
}
