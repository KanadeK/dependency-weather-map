import os from 'node:os';
import process from 'node:process';

import { analyzeSnapshot } from '../src/core/analyze';
import type { EcosystemSnapshot } from '../src/core/model';
import { APP_VERSION } from '../src/core/version';

const BENCHMARK_CLOCK = new Date('2026-07-23T00:00:00.000Z');
const DEFAULT_SIZES = [100, 500, 1_000] as const;

function syntheticChain(size: number): EcosystemSnapshot {
  const packageIds = Array.from({ length: size }, (_, index) => `pkg:bench-${index}@1.0.0`);
  return {
    schemaVersion: '1.0',
    source: 'package-lock',
    sourceFile: `synthetic-${size}-package-lock.json`,
    rootId: 'root:benchmark@1.0.0',
    packages: [
      {
        id: 'root:benchmark@1.0.0',
        name: 'benchmark',
        version: '1.0.0',
        direct: false,
        kind: 'root',
        dependencies: packageIds.slice(0, Math.min(12, size)),
      },
      ...packageIds.map((id, index) => ({
        id,
        name: `bench-${index}`,
        version: '1.0.0',
        direct: index < 12,
        kind: index < 12 ? ('production' as const) : ('transitive' as const),
        dependencies: index + 1 < size ? [packageIds[index + 1]!] : [],
      })),
    ],
  };
}

function measuredSample(packageCount: number) {
  const snapshot = syntheticChain(packageCount);
  const memoryBefore = process.memoryUsage().heapUsed;
  const startedAt = performance.now();
  const analysis = analyzeSnapshot(snapshot, {}, { now: BENCHMARK_CLOCK });
  const durationMs = performance.now() - startedAt;
  const memoryAfter = process.memoryUsage().heapUsed;

  return {
    packageCount,
    edgeCount: analysis.edges.length,
    durationMs: Math.round(durationMs * 10) / 10,
    heapDeltaMiB: Math.round(((memoryAfter - memoryBefore) / 1_048_576) * 10) / 10,
    overallRisk: analysis.summary.overallRisk,
    criticalPathCount: analysis.criticalPaths.length,
  };
}

export function runBenchmark(sizes: readonly number[] = DEFAULT_SIZES) {
  const processor = os.cpus()[0];
  return {
    schemaVersion: '1.0',
    toolVersion: APP_VERSION,
    generatedAt: new Date().toISOString(),
    analysisClock: BENCHMARK_CLOCK.toISOString(),
    runtime: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      processor: processor?.model ?? 'unknown',
      logicalCores: os.cpus().length,
      totalMemoryGiB: Math.round((os.totalmem() / 1_073_741_824) * 10) / 10,
    },
    samples: sizes.map(measuredSample),
  };
}

process.stdout.write(`${JSON.stringify(runBenchmark(), null, 2)}\n`);
