import { describe, expect, it } from 'vitest';

import { FixtureFormatError, parseFixtureMetadata } from '../../src/adapters/fixture';

describe('fixture metadata adapter', () => {
  it('validates deterministic fixture metadata and applies shared provenance', () => {
    const result = parseFixtureMetadata(
      JSON.stringify({
        schemaVersion: '1.0',
        license: 'MIT',
        observedAt: '2026-07-20T00:00:00.000Z',
        packages: {
          'pkg:climate-core@2.0.0': {
            latestVersion: '2.1.0',
            lastReleaseAt: '2026-07-10T00:00:00.000Z',
            lastActivityAt: '2026-07-18T00:00:00.000Z',
            releasesLast90Days: 3,
            releasesLast365Days: 10,
            maintainerCount: 4,
            repositoryUrl: null,
            archived: false,
          },
        },
      }),
    );

    expect(result['pkg:climate-core@2.0.0']).toMatchObject({
      source: 'fixture',
      observedAt: '2026-07-20T00:00:00.000Z',
      latestVersion: '2.1.0',
    });
  });

  it('rejects malformed fixtures instead of filling fields with healthy defaults', () => {
    expect(() =>
      parseFixtureMetadata(
        JSON.stringify({
          schemaVersion: '1.0',
          license: 'MIT',
          observedAt: 'not-a-date',
          packages: {},
        }),
      ),
    ).toThrow(FixtureFormatError);
  });
});
