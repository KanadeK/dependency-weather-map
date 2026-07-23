import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { readFixtureMetadataFromDisk, readLockfileFromDisk } from '../../src/adapters/file';
import { analyzeSnapshot } from '../../src/core/analyze';
import { createCycloneDxSbom, createUpgradePlan } from '../../src/core/export';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const now = new Date('2026-07-23T00:00:00.000Z');
const cases = [
  { id: 'healthy', lockfile: 'package-lock.json', weather: 'clear', riskBand: [0, 25] },
  { id: 'single-point', lockfile: 'package-lock.json', weather: 'breezy', riskBand: [25, 45] },
  { id: 'version-storm', lockfile: 'pnpm-lock.yaml', weather: 'rain', riskBand: [45, 70] },
] as const;

describe('committed sample ecosystems', () => {
  it.each(cases)(
    'analyzes $id offline and exports its real graph',
    async ({ id, lockfile, weather, riskBand }) => {
      const scenarioDirectory = path.join(projectRoot, 'examples', id);
      const [snapshot, metadata] = await Promise.all([
        readLockfileFromDisk(path.join(scenarioDirectory, lockfile)),
        readFixtureMetadataFromDisk(path.join(scenarioDirectory, 'metadata.json')),
      ]);
      const analysis = analyzeSnapshot(snapshot, metadata, { now });
      const sbom = createCycloneDxSbom(analysis);
      const plan = createUpgradePlan(analysis);

      expect(analysis.summary.weather).toBe(weather);
      expect(analysis.summary.overallRisk).toBeGreaterThanOrEqual(riskBand[0]);
      expect(analysis.summary.overallRisk).toBeLessThan(riskBand[1]);
      expect(analysis.nodes).toHaveLength(analysis.summary.packageCount + 1);
      expect(sbom.components).toHaveLength(analysis.summary.packageCount);
      expect(plan.summary.actionCount).toBe(plan.items.length);
    },
  );

  it('orders the scenarios by measured ecosystem risk', async () => {
    const risks: number[] = [];
    for (const scenario of cases) {
      const directory = path.join(projectRoot, 'examples', scenario.id);
      const snapshot = await readLockfileFromDisk(path.join(directory, scenario.lockfile));
      const metadata = await readFixtureMetadataFromDisk(path.join(directory, 'metadata.json'));
      risks.push(analyzeSnapshot(snapshot, metadata, { now }).summary.overallRisk);
    }

    expect(risks[0]).toBeLessThan(risks[1] ?? 0);
    expect(risks[1]).toBeLessThan(risks[2] ?? 0);
  });
});
