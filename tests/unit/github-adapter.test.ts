import { describe, expect, it, vi } from 'vitest';

import { enrichMetadataWithGitHub } from '../../src/adapters/github';
import type { MetadataMap } from '../../src/core/model';

const base: MetadataMap = {
  'pkg:climate-core@1.2.0': {
    source: 'npm',
    observedAt: '2026-07-23T00:00:00.000Z',
    latestVersion: '2.0.0',
    lastReleaseAt: '2026-07-10T00:00:00.000Z',
    lastActivityAt: '2026-07-10T00:00:00.000Z',
    releasesLast90Days: 2,
    releasesLast365Days: 8,
    maintainerCount: 2,
    repositoryUrl: 'https://github.com/example/climate-core',
    archived: null,
  },
};

describe('GitHub metadata adapter', () => {
  it('enriches repository activity without exposing the transient token', async () => {
    const transientToken = ['runtime', 'credential'].join('-');
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          html_url: 'https://github.com/example/climate-core',
          pushed_at: '2026-07-22T00:00:00.000Z',
          archived: true,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const result = await enrichMetadataWithGitHub(base, {
      now: new Date('2026-07-23T00:00:00.000Z'),
      fetcher,
      token: transientToken,
    });

    expect(fetcher).toHaveBeenCalledWith(
      'https://api.github.com/repos/example/climate-core',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Bearer ${transientToken}` }),
      }),
    );
    expect(result.metadata['pkg:climate-core@1.2.0']).toMatchObject({
      source: 'npm+github',
      lastActivityAt: '2026-07-22T00:00:00.000Z',
      archived: true,
    });
    expect(JSON.stringify(result)).not.toContain(transientToken);
  });

  it('marks non-GitHub repository URLs as unsupported without a request', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          html_url: 'https://github.com/example/climate-core',
          pushed_at: '2026-07-22T00:00:00.000Z',
          archived: false,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    const result = await enrichMetadataWithGitHub(
      {
        ...base,
        'pkg:other@1.0.0': {
          ...base['pkg:climate-core@1.2.0']!,
          repositoryUrl: 'https://code.example/other',
        },
      },
      {
        now: new Date('2026-07-23T00:00:00.000Z'),
        fetcher,
      },
    );

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.warnings).toContainEqual(
      expect.objectContaining({
        packageId: 'pkg:other@1.0.0',
        code: 'UNSUPPORTED_REPOSITORY',
      }),
    );
  });
});
