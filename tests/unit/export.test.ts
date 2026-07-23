import { describe, expect, it } from 'vitest';

import { analyzeSnapshot } from '../../src/core/analyze';
import { createCycloneDxSbom, createUpgradePlan } from '../../src/core/export';
import type { EcosystemSnapshot, MetadataMap } from '../../src/core/model';

const now = new Date('2026-07-23T00:00:00.000Z');
const snapshot: EcosystemSnapshot = {
  schemaVersion: '1.0',
  source: 'package-lock',
  sourceFile: 'package-lock.json',
  rootId: 'root:sample@1.0.0',
  packages: [
    {
      id: 'root:sample@1.0.0',
      name: 'sample',
      version: '1.0.0',
      direct: false,
      kind: 'root',
      dependencies: ['pkg:climate-core@1.0.0'],
    },
    {
      id: 'pkg:climate-core@1.0.0',
      name: 'climate-core',
      version: '1.0.0',
      direct: true,
      kind: 'production',
      dependencies: [],
    },
  ],
};
const metadata: MetadataMap = {
  'pkg:climate-core@1.0.0': {
    source: 'fixture',
    observedAt: now.toISOString(),
    latestVersion: '3.0.0',
    lastReleaseAt: '2026-07-10T00:00:00.000Z',
    lastActivityAt: '2026-07-20T00:00:00.000Z',
    releasesLast90Days: 8,
    releasesLast365Days: 14,
    maintainerCount: 2,
    repositoryUrl: 'https://reader:private@github.com/example/climate-core.git?access=private',
    archived: false,
  },
};

describe('analysis exports', () => {
  it('creates deterministic CycloneDX-style JSON from the actual analysis graph', () => {
    const analysis = analyzeSnapshot(snapshot, metadata, { now });
    const first = createCycloneDxSbom(analysis);
    const second = createCycloneDxSbom(analysis);
    const serialized = JSON.stringify(first);

    expect(first.serialNumber).toBe(second.serialNumber);
    expect(first.components).toEqual([
      expect.objectContaining({
        name: 'climate-core',
        version: '1.0.0',
        'bom-ref': 'pkg:climate-core@1.0.0',
      }),
    ]);
    expect(first.dependencies).toContainEqual({
      ref: snapshot.rootId,
      dependsOn: ['pkg:climate-core@1.0.0'],
    });
    expect(serialized).not.toContain('reader');
    expect(serialized).not.toContain('private');
  });

  it('prioritizes a real major upgrade and carries the upstream path', () => {
    const analysis = analyzeSnapshot(snapshot, metadata, { now });
    const plan = createUpgradePlan(analysis);

    expect(plan.items).toHaveLength(1);
    expect(plan.items[0]).toMatchObject({
      packageId: 'pkg:climate-core@1.0.0',
      fromVersion: '1.0.0',
      toVersion: '3.0.0',
      changeType: 'major',
      path: ['sample', 'climate-core'],
    });
    expect(plan.items[0]?.priority).toBeGreaterThan(50);
  });
});
