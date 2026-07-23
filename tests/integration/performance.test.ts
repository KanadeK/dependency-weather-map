import { performance } from 'node:perf_hooks';

import { describe, expect, it } from 'vitest';

import { analyzeSnapshot } from '../../src/core/analyze';
import type { EcosystemSnapshot } from '../../src/core/model';

function syntheticChain(size: number): EcosystemSnapshot {
  const packageIds = Array.from({ length: size }, (_, index) => `pkg:synthetic-${index}@1.0.0`);
  return {
    schemaVersion: '1.0',
    source: 'package-lock',
    sourceFile: 'synthetic-package-lock.json',
    rootId: 'root:synthetic@1.0.0',
    packages: [
      {
        id: 'root:synthetic@1.0.0',
        name: 'synthetic',
        version: '1.0.0',
        direct: false,
        kind: 'root',
        dependencies: packageIds.slice(0, Math.min(12, size)),
      },
      ...packageIds.map((id, index) => ({
        id,
        name: `synthetic-${index}`,
        version: '1.0.0',
        direct: index < 12,
        kind: index < 12 ? ('production' as const) : ('transitive' as const),
        dependencies: index + 1 < size ? [packageIds[index + 1]!] : [],
      })),
    ],
  };
}

describe('core performance baseline', () => {
  it('analyzes a deterministic 1,000-package graph within a generous CI budget', () => {
    const snapshot = syntheticChain(1_000);
    const startedAt = performance.now();
    const analysis = analyzeSnapshot(
      snapshot,
      {},
      {
        now: new Date('2026-07-23T00:00:00.000Z'),
      },
    );
    const duration = performance.now() - startedAt;

    expect(analysis.summary.packageCount).toBe(1_000);
    expect(analysis.nodes).toHaveLength(1_001);
    expect(analysis.criticalPaths).toHaveLength(8);
    expect(duration).toBeLessThan(10_000);
  });
});
