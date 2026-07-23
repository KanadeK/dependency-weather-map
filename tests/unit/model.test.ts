import { describe, expect, it } from 'vitest';

import { ecosystemSnapshotSchema, packageMetadataSchema } from '../../src/core/model';

describe('domain schema validation', () => {
  it('rejects snapshots with a missing root or dangling dependency edge', () => {
    const missingRoot = ecosystemSnapshotSchema.safeParse({
      schemaVersion: '1.0',
      source: 'package-lock',
      sourceFile: 'package-lock.json',
      rootId: 'root:missing@1.0.0',
      packages: [
        {
          id: 'pkg:leaf@1.0.0',
          name: 'leaf',
          version: '1.0.0',
          direct: true,
          kind: 'production',
          dependencies: ['pkg:absent@1.0.0'],
        },
      ],
    });

    expect(missingRoot.success).toBe(false);
    if (!missingRoot.success) {
      expect(missingRoot.error.issues.map((issue) => issue.message)).toEqual(
        expect.arrayContaining([
          'The root package must be present in the package list.',
          'Dependency pkg:absent@1.0.0 is not present in the package list.',
        ]),
      );
    }
  });

  it('rejects malformed metadata timestamps and negative counts', () => {
    const parsed = packageMetadataSchema.safeParse({
      source: 'fixture',
      observedAt: 'yesterday',
      latestVersion: '1.0.0',
      lastReleaseAt: null,
      lastActivityAt: null,
      releasesLast90Days: -1,
      releasesLast365Days: 2,
      maintainerCount: 1,
      repositoryUrl: null,
      archived: false,
    });

    expect(parsed.success).toBe(false);
  });
});
