import { describe, expect, it } from 'vitest';

import { analyzeSnapshot } from '../../src/core/analyze';
import type { EcosystemSnapshot, PackageMetadata } from '../../src/core/model';

const now = new Date('2026-07-23T00:00:00.000Z');

const snapshot: EcosystemSnapshot = {
  schemaVersion: '1.0',
  source: 'package-lock',
  sourceFile: 'package-lock.json',
  rootId: 'root:weather-app@1.0.0',
  packages: [
    {
      id: 'root:weather-app@1.0.0',
      name: 'weather-app',
      version: '1.0.0',
      direct: false,
      kind: 'root',
      dependencies: ['pkg:gateway@2.0.0', 'pkg:theme@1.0.0'],
    },
    {
      id: 'pkg:gateway@2.0.0',
      name: 'gateway',
      version: '2.0.0',
      direct: true,
      kind: 'production',
      dependencies: ['pkg:shared-core@1.0.0'],
    },
    {
      id: 'pkg:theme@1.0.0',
      name: 'theme',
      version: '1.0.0',
      direct: true,
      kind: 'production',
      dependencies: ['pkg:shared-core@1.0.0'],
    },
    {
      id: 'pkg:shared-core@1.0.0',
      name: 'shared-core',
      version: '1.0.0',
      direct: false,
      kind: 'transitive',
      dependencies: [],
    },
  ],
};

function packageMetadata(latestVersion: string): PackageMetadata {
  return {
    source: 'fixture',
    observedAt: now.toISOString(),
    latestVersion,
    lastReleaseAt: '2026-07-10T00:00:00.000Z',
    lastActivityAt: '2026-07-12T00:00:00.000Z',
    releasesLast90Days: 3,
    releasesLast365Days: 10,
    maintainerCount: 3,
    repositoryUrl: null,
    archived: false,
  };
}

describe('ecosystem analysis', () => {
  it('raises upstream exposure and path risk when a shared critical dependency changes', () => {
    const baselineMetadata = {
      'pkg:gateway@2.0.0': packageMetadata('2.0.0'),
      'pkg:theme@1.0.0': packageMetadata('1.0.0'),
      'pkg:shared-core@1.0.0': packageMetadata('1.0.0'),
    };
    const stormMetadata = {
      ...baselineMetadata,
      'pkg:shared-core@1.0.0': {
        ...packageMetadata('5.0.0'),
        releasesLast90Days: 20,
        releasesLast365Days: 24,
      },
    };

    const baseline = analyzeSnapshot(snapshot, baselineMetadata, { now });
    const storm = analyzeSnapshot(snapshot, stormMetadata, { now });
    const baselineRoot = baseline.nodes.find((node) => node.id === snapshot.rootId);
    const stormRoot = storm.nodes.find((node) => node.id === snapshot.rootId);
    const stormPath = storm.criticalPaths.find((path) => path.targetId === 'pkg:shared-core@1.0.0');

    expect(stormRoot?.score.exposureRisk).toBeGreaterThan(
      (baselineRoot?.score.exposureRisk ?? 0) + 20,
    );
    expect(stormPath?.packageIds).toEqual([
      snapshot.rootId,
      'pkg:gateway@2.0.0',
      'pkg:shared-core@1.0.0',
    ]);
    expect(stormPath?.propagatedRisk).toBeGreaterThan(25);
  });

  it('exposes formulas, missing data, criticality, and deterministic generation time', () => {
    const analysis = analyzeSnapshot(
      snapshot,
      {
        'pkg:gateway@2.0.0': packageMetadata('2.0.0'),
      },
      { now },
    );

    expect(analysis.generatedAt).toBe(now.toISOString());
    expect(analysis.formulas.ownRisk).toContain('maintenance');
    expect(analysis.formulas.ecosystemRisk).toContain('highest package risk');
    expect(
      analysis.nodes.find((node) => node.id === 'pkg:shared-core@1.0.0')?.score.missingData,
    ).toContain('latestVersion');
    expect(
      analysis.nodes.find((node) => node.id === 'pkg:shared-core@1.0.0')?.criticality,
    ).toBeGreaterThan(
      analysis.nodes.find((node) => node.id === 'pkg:gateway@2.0.0')?.criticality ?? 100,
    );
  });
});
