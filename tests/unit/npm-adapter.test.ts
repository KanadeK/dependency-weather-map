import { describe, expect, it, vi } from 'vitest';

import { fetchNpmMetadata } from '../../src/adapters/npm';
import type { PackageNode } from '../../src/core/model';

const packages: PackageNode[] = [
  {
    id: 'root:sample@1.0.0',
    name: 'sample',
    version: '1.0.0',
    direct: false,
    kind: 'root',
    dependencies: ['pkg:@climate/core@1.2.0'],
  },
  {
    id: 'pkg:@climate/core@1.2.0',
    name: '@climate/core',
    version: '1.2.0',
    direct: true,
    kind: 'production',
    dependencies: [],
  },
];

describe('npm metadata adapter', () => {
  it('derives release cadence and maintenance fields from a registry response', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          'dist-tags': { latest: '2.0.0' },
          time: {
            created: '2024-01-01T00:00:00.000Z',
            modified: '2026-07-20T00:00:00.000Z',
            '1.2.0': '2026-01-01T00:00:00.000Z',
            '1.5.0': '2026-05-10T00:00:00.000Z',
            '2.0.0': '2026-07-10T00:00:00.000Z',
          },
          maintainers: [{ name: 'maintainer-a' }, { name: 'maintainer-b' }],
          repository: { url: 'git+https://github.com/example/climate-core.git' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const result = await fetchNpmMetadata(packages, {
      now: new Date('2026-07-23T00:00:00.000Z'),
      fetcher,
    });

    expect(fetcher).toHaveBeenCalledWith(
      'https://registry.npmjs.org/%40climate%2Fcore',
      expect.objectContaining({ headers: expect.any(Object) }),
    );
    expect(result.warnings).toEqual([]);
    expect(result.metadata['pkg:@climate/core@1.2.0']).toMatchObject({
      source: 'npm',
      latestVersion: '2.0.0',
      releasesLast90Days: 2,
      releasesLast365Days: 3,
      maintainerCount: 2,
      repositoryUrl: 'https://github.com/example/climate-core',
    });
  });

  it('returns an explicit warning when the registry is unavailable', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));

    const result = await fetchNpmMetadata(packages, {
      now: new Date('2026-07-23T00:00:00.000Z'),
      fetcher,
    });

    expect(result.metadata).toEqual({});
    expect(result.warnings).toEqual([
      expect.objectContaining({
        packageId: 'pkg:@climate/core@1.2.0',
        code: 'HTTP_ERROR',
      }),
    ]);
  });
});
