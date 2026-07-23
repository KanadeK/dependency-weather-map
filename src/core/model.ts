import { z } from 'zod';

export const dependencyKindSchema = z.enum([
  'root',
  'production',
  'development',
  'optional',
  'transitive',
]);
export type DependencyKind = z.infer<typeof dependencyKindSchema>;

export const lockfileSourceSchema = z.enum(['package-lock', 'pnpm-lock', 'requirements']);
export type LockfileSource = z.infer<typeof lockfileSourceSchema>;

export const packageNodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1).nullable(),
  direct: z.boolean(),
  kind: dependencyKindSchema,
  dependencies: z.array(z.string().min(1)),
});
export type PackageNode = z.infer<typeof packageNodeSchema>;

export const ecosystemSnapshotSchema = z
  .object({
    schemaVersion: z.literal('1.0'),
    source: lockfileSourceSchema,
    sourceFile: z.string().min(1),
    rootId: z.string().min(1),
    packages: z.array(packageNodeSchema).min(1),
  })
  .superRefine((snapshot, context) => {
    const ids = new Set(snapshot.packages.map((item) => item.id));

    if (!ids.has(snapshot.rootId)) {
      context.addIssue({
        code: 'custom',
        message: 'The root package must be present in the package list.',
        path: ['rootId'],
      });
    }

    for (const [index, packageNode] of snapshot.packages.entries()) {
      for (const dependencyId of packageNode.dependencies) {
        if (!ids.has(dependencyId)) {
          context.addIssue({
            code: 'custom',
            message: `Dependency ${dependencyId} is not present in the package list.`,
            path: ['packages', index, 'dependencies'],
          });
        }
      }
    }
  });
export type EcosystemSnapshot = z.infer<typeof ecosystemSnapshotSchema>;

export const metadataSourceSchema = z.enum(['fixture', 'npm', 'github', 'npm+github', 'none']);
export type MetadataSource = z.infer<typeof metadataSourceSchema>;

export const packageMetadataSchema = z.object({
  source: metadataSourceSchema,
  observedAt: z.string().datetime(),
  latestVersion: z.string().min(1).nullable(),
  lastReleaseAt: z.string().datetime().nullable(),
  lastActivityAt: z.string().datetime().nullable(),
  releasesLast90Days: z.number().int().nonnegative().nullable(),
  releasesLast365Days: z.number().int().nonnegative().nullable(),
  maintainerCount: z.number().int().nonnegative().nullable(),
  repositoryUrl: z.string().url().nullable(),
  archived: z.boolean().nullable(),
});
export type PackageMetadata = z.infer<typeof packageMetadataSchema>;

export const weatherSchema = z.enum(['clear', 'breezy', 'rain', 'storm']);
export type Weather = z.infer<typeof weatherSchema>;

export interface ScoreFactor {
  key: string;
  label: string;
  value: number;
  weight: number;
  contribution: number;
  explanation: string;
}

export interface PackageScore {
  activity: number;
  maintenance: number;
  staleness: number;
  breakingChange: number;
  releasePressure: number;
  criticality: number;
  uncertainty: number;
  confidence: number;
  ownRisk: number;
  exposureRisk: number;
  weather: Weather;
  missingData: string[];
  factors: ScoreFactor[];
}

export interface GraphMetric {
  criticality: number;
  dependentCount: number;
  depth: number | null;
}

export interface AnalyzedPackage extends PackageNode, GraphMetric {
  metadata: PackageMetadata | null;
  score: PackageScore;
}

export interface DependencyEdge {
  source: string;
  target: string;
}

export interface CriticalPath {
  targetId: string;
  packageIds: string[];
  packageNames: string[];
  ownRisk: number;
  propagatedRisk: number;
  reason: string;
}

export interface AnalysisSummary {
  packageCount: number;
  directDependencyCount: number;
  overallRisk: number;
  weather: Weather;
  averageConfidence: number;
  weatherCounts: Record<Weather, number>;
}

export interface EcosystemAnalysis {
  schemaVersion: '1.0';
  generatedAt: string;
  source: LockfileSource;
  sourceFile: string;
  rootId: string;
  nodes: AnalyzedPackage[];
  edges: DependencyEdge[];
  criticalPaths: CriticalPath[];
  summary: AnalysisSummary;
  formulas: {
    activity: string;
    ownRisk: string;
    exposureRisk: string;
    ecosystemRisk: string;
    uncertainty: string;
  };
}

export type MetadataMap = Record<string, PackageMetadata>;
