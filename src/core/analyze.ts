import {
  type AnalyzedPackage,
  type CriticalPath,
  type EcosystemAnalysis,
  type EcosystemSnapshot,
  type MetadataMap,
  type PackageMetadata,
  type PackageScore,
  type Weather,
} from './model';
import { buildDependencyGraph, calculateGraphMetrics, shortestDependencyPath } from './graph';
import { scorePackage, weatherForRisk } from './scoring';

const PROPAGATION_DECAY = 0.72;

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function metadataFor(
  packageNode: EcosystemSnapshot['packages'][number],
  metadata: MetadataMap,
): PackageMetadata | null {
  const versionKey = `${packageNode.name}@${packageNode.version ?? 'unknown'}`;
  return metadata[packageNode.id] ?? metadata[versionKey] ?? metadata[packageNode.name] ?? null;
}

function rootScore(): PackageScore {
  return {
    activity: 100,
    maintenance: 0,
    staleness: 0,
    breakingChange: 0,
    releasePressure: 0,
    criticality: 0,
    uncertainty: 0,
    confidence: 100,
    ownRisk: 0,
    exposureRisk: 0,
    weather: 'clear',
    missingData: [],
    factors: [
      {
        key: 'dependencyExposure',
        label: 'Dependency exposure',
        value: 0,
        weight: 1,
        contribution: 0,
        explanation:
          'Root weather is propagated from dependency paths rather than package metadata.',
      },
    ],
  };
}

function propagateExposure(snapshot: EcosystemSnapshot, nodes: AnalyzedPackage[]): void {
  const exposure = new Map(nodes.map((node) => [node.id, node.score.ownRisk]));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  for (let iteration = 0; iteration < snapshot.packages.length; iteration += 1) {
    const next = new Map(exposure);
    for (const packageNode of [...snapshot.packages].sort((left, right) =>
      left.id.localeCompare(right.id),
    )) {
      const childExposure = packageNode.dependencies.map(
        (dependencyId) => (exposure.get(dependencyId) ?? 0) * PROPAGATION_DECAY,
      );
      const ownRisk = nodeById.get(packageNode.id)?.score.ownRisk ?? 0;
      next.set(packageNode.id, Math.max(ownRisk, ...childExposure, 0));
    }
    for (const [id, value] of next) {
      exposure.set(id, value);
    }
  }

  for (const node of nodes) {
    const exposureRisk = round(exposure.get(node.id) ?? node.score.ownRisk);
    node.score.exposureRisk = exposureRisk;
    node.score.weather = weatherForRisk(exposureRisk);
    if (node.id === snapshot.rootId) {
      const rootFactor = node.score.factors[0];
      if (rootFactor) {
        rootFactor.value = exposureRisk;
        rootFactor.contribution = exposureRisk;
        rootFactor.explanation =
          'Root weather equals the strongest dependency-path risk after 0.72 decay per edge.';
      }
    }
  }
}

function criticalPaths(snapshot: EcosystemSnapshot, nodes: AnalyzedPackage[]): CriticalPath[] {
  const names = new Map(snapshot.packages.map((item) => [item.id, item.name]));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  return nodes
    .filter((node) => node.id !== snapshot.rootId)
    .map((node) => {
      const packageIds = shortestDependencyPath(snapshot, node.id) ?? [node.id];
      const edgeCount = Math.max(0, packageIds.length - 1);
      const strongestFactor = [...node.score.factors].sort(
        (left, right) => right.contribution - left.contribution,
      )[0];
      return {
        targetId: node.id,
        packageIds,
        packageNames: packageIds.map((id) => names.get(id) ?? id),
        ownRisk: node.score.ownRisk,
        propagatedRisk: round(node.score.ownRisk * PROPAGATION_DECAY ** edgeCount),
        reason: strongestFactor?.explanation ?? 'No dominant risk factor was available.',
      };
    })
    .sort((left, right) => {
      const leftNode = nodeById.get(left.targetId);
      const rightNode = nodeById.get(right.targetId);
      const leftImpact = left.ownRisk * (0.5 + (leftNode?.criticality ?? 0) / 100);
      const rightImpact = right.ownRisk * (0.5 + (rightNode?.criticality ?? 0) / 100);
      return rightImpact - leftImpact || left.targetId.localeCompare(right.targetId);
    })
    .slice(0, 8);
}

function weatherCounts(nodes: AnalyzedPackage[], rootId: string): Record<Weather, number> {
  const counts: Record<Weather, number> = {
    clear: 0,
    breezy: 0,
    rain: 0,
    storm: 0,
  };
  for (const node of nodes) {
    if (node.id !== rootId) {
      counts[node.score.weather] += 1;
    }
  }
  return counts;
}

export interface AnalyzeOptions {
  now: Date;
}

export function analyzeSnapshot(
  snapshot: EcosystemSnapshot,
  metadata: MetadataMap,
  options: AnalyzeOptions,
): EcosystemAnalysis {
  const graph = buildDependencyGraph(snapshot);
  const metrics = calculateGraphMetrics(snapshot, graph);
  const nodes: AnalyzedPackage[] = snapshot.packages.map((packageNode) => {
    const metric = metrics[packageNode.id] ?? {
      criticality: 0,
      dependentCount: 0,
      depth: null,
    };
    const packageMetadata =
      packageNode.id === snapshot.rootId ? null : metadataFor(packageNode, metadata);
    const score =
      packageNode.id === snapshot.rootId
        ? rootScore()
        : scorePackage({
            currentVersion: packageNode.version,
            metadata: packageMetadata,
            criticality: metric.criticality,
            now: options.now,
          });

    return {
      ...packageNode,
      ...metric,
      metadata: packageMetadata,
      score,
    };
  });

  propagateExposure(snapshot, nodes);
  const root = nodes.find((node) => node.id === snapshot.rootId);
  const nonRoot = nodes.filter((node) => node.id !== snapshot.rootId);
  const averageConfidence =
    nonRoot.length === 0
      ? 100
      : nonRoot.reduce((sum, node) => sum + node.score.confidence, 0) / nonRoot.length;
  const averageOwnRisk =
    nonRoot.length === 0
      ? 0
      : nonRoot.reduce((sum, node) => sum + node.score.ownRisk, 0) / nonRoot.length;
  const maximumOwnRisk = Math.max(...nonRoot.map((node) => node.score.ownRisk), 0);
  const ecosystemRisk = round(
    Math.max(root?.score.exposureRisk ?? 0, maximumOwnRisk * 0.7 + averageOwnRisk * 0.3),
  );

  return {
    schemaVersion: '1.0',
    generatedAt: options.now.toISOString(),
    source: snapshot.source,
    sourceFile: snapshot.sourceFile,
    rootId: snapshot.rootId,
    nodes,
    edges: snapshot.packages.flatMap((packageNode) =>
      packageNode.dependencies.map((dependencyId) => ({
        source: packageNode.id,
        target: dependencyId,
      })),
    ),
    criticalPaths: criticalPaths(snapshot, nodes),
    summary: {
      packageCount: nonRoot.length,
      directDependencyCount: nonRoot.filter((node) => node.direct).length,
      overallRisk: ecosystemRisk,
      weather: weatherForRisk(ecosystemRisk),
      averageConfidence: round(averageConfidence),
      weatherCounts: weatherCounts(nodes, snapshot.rootId),
    },
    formulas: {
      activity: 'activity = 0.68 × activity recency + 0.32 × annual release cadence',
      ownRisk:
        'own risk = 0.20 × maintenance + 0.22 × staleness + 0.20 × breaking change + 0.13 × release pressure + 0.15 × criticality + 0.10 × uncertainty',
      exposureRisk:
        'exposure risk = max(own risk, strongest dependency exposure × 0.72 per graph edge)',
      ecosystemRisk:
        'ecosystem risk = max(root path exposure, 0.70 × highest package risk + 0.30 × average package risk)',
      uncertainty: 'uncertainty = metadata source floor + 80 × missing scoring fields / 7',
    },
  };
}
