import { describe, expect, it } from 'vitest';

import type { PackageMetadata } from '../../src/core/model';
import { scorePackage, weatherForRisk } from '../../src/core/scoring';

const now = new Date('2026-07-23T00:00:00.000Z');

function metadata(overrides: Partial<PackageMetadata> = {}): PackageMetadata {
  return {
    source: 'fixture',
    observedAt: now.toISOString(),
    latestVersion: '2.4.0',
    lastReleaseAt: '2026-07-01T00:00:00.000Z',
    lastActivityAt: '2026-07-10T00:00:00.000Z',
    releasesLast90Days: 3,
    releasesLast365Days: 12,
    maintainerCount: 4,
    repositoryUrl: 'https://github.com/example/climate-core',
    archived: false,
    ...overrides,
  };
}

describe('package scoring', () => {
  it('keeps healthy, current dependencies in clear conditions', () => {
    const score = scorePackage({
      currentVersion: '2.4.0',
      metadata: metadata(),
      criticality: 30,
      now,
    });

    expect(score.weather).toBe('clear');
    expect(score.ownRisk).toBeLessThan(25);
    expect(score.activity).toBeGreaterThan(80);
    expect(score.confidence).toBeGreaterThan(90);
  });

  it('makes major version drift and a release burst visible in the formula', () => {
    const score = scorePackage({
      currentVersion: '1.2.0',
      metadata: metadata({
        latestVersion: '4.0.0',
        releasesLast90Days: 18,
        releasesLast365Days: 23,
      }),
      criticality: 65,
      now,
    });

    expect(score.breakingChange).toBeGreaterThanOrEqual(90);
    expect(score.releasePressure).toBeGreaterThanOrEqual(90);
    expect(score.ownRisk).toBeGreaterThan(50);
    expect(score.factors.find((factor) => factor.key === 'breakingChange')?.explanation).toContain(
      'three major lines',
    );

    const singleMajor = scorePackage({
      currentVersion: '1.2.0',
      metadata: metadata({ latestVersion: '2.0.0' }),
      criticality: 65,
      now,
    });
    expect(
      singleMajor.factors.find((factor) => factor.key === 'breakingChange')?.explanation,
    ).toContain('one major line behind');
  });

  it('represents missing metadata as uncertainty rather than fabricated health', () => {
    const score = scorePackage({
      currentVersion: null,
      metadata: null,
      criticality: 50,
      now,
    });

    expect(score.uncertainty).toBe(100);
    expect(score.confidence).toBe(0);
    expect(score.missingData).toContain('latestVersion');
    expect(score.factors.every((factor) => Number.isFinite(factor.contribution))).toBe(true);
  });

  it('treats archived or concentrated ecosystems as maintenance risk signals', () => {
    const archived = scorePackage({
      currentVersion: '2.4.0',
      metadata: metadata({ archived: true, maintainerCount: 0 }),
      criticality: 80,
      now,
    });
    const concentrated = scorePackage({
      currentVersion: '2.4.0',
      metadata: metadata({ maintainerCount: 1, releasesLast365Days: 1 }),
      criticality: 80,
      now,
    });

    expect(archived.maintenance).toBe(100);
    expect(archived.factors[0]?.explanation).toContain('archived');
    expect(concentrated.maintenance).toBeGreaterThan(20);
  });

  it('distinguishes pre-1.0, minor, and patch upgrade exposure', () => {
    const preOne = scorePackage({
      currentVersion: '0.2.0',
      metadata: metadata({ latestVersion: '0.5.0' }),
      criticality: 10,
      now,
    });
    const minor = scorePackage({
      currentVersion: '2.1.0',
      metadata: metadata({ latestVersion: '2.4.0' }),
      criticality: 10,
      now,
    });
    const patch = scorePackage({
      currentVersion: '2.4.0',
      metadata: metadata({ latestVersion: '2.4.3' }),
      criticality: 10,
      now,
    });

    expect(preOne.breakingChange).toBeGreaterThan(minor.breakingChange);
    expect(minor.breakingChange).toBeGreaterThan(patch.breakingChange);
    expect(patch.breakingChange).toBeGreaterThan(0);
  });

  it('uses the injected clock for old or invalid activity timestamps', () => {
    const old = scorePackage({
      currentVersion: '1.0.0',
      metadata: metadata({
        latestVersion: '1.0.0',
        lastActivityAt: '2023-01-01T00:00:00.000Z',
        lastReleaseAt: '2023-01-01T00:00:00.000Z',
        releasesLast90Days: 0,
        releasesLast365Days: 0,
      }),
      criticality: 40,
      now,
    });
    const invalid = scorePackage({
      currentVersion: 'not-semver',
      metadata: metadata({
        latestVersion: 'also-not-semver',
        lastActivityAt: 'not-a-date',
        lastReleaseAt: null,
      }),
      criticality: 40,
      now,
    });

    expect(old.activity).toBeLessThan(15);
    expect(old.staleness).toBeGreaterThan(30);
    expect(invalid.breakingChange).toBe(40);
  });

  it('maps every weather boundary deterministically', () => {
    expect([
      weatherForRisk(0),
      weatherForRisk(24.9),
      weatherForRisk(25),
      weatherForRisk(44.9),
      weatherForRisk(45),
      weatherForRisk(69.9),
      weatherForRisk(70),
    ]).toEqual(['clear', 'clear', 'breezy', 'breezy', 'rain', 'rain', 'storm']);
  });
});
