import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';

import { afterEach, describe, expect, it } from 'vitest';

import { enrichMetadataWithGitHub } from '../../src/adapters/github';
import { fetchNpmMetadata } from '../../src/adapters/npm';
import type { PackageNode } from '../../src/core/model';

const packages: PackageNode[] = [
  {
    id: 'root:fixture-server@1.0.0',
    name: 'fixture-server',
    version: '1.0.0',
    direct: false,
    kind: 'root',
    dependencies: ['pkg:weather-core@1.0.0'],
  },
  {
    id: 'pkg:weather-core@1.0.0',
    name: 'weather-core',
    version: '1.0.0',
    direct: true,
    kind: 'production',
    dependencies: [],
  },
];

interface RecordedRequest {
  url: string;
  headers: IncomingHttpHeaders;
}

let activeServer: Server | null = null;

afterEach(async () => {
  if (activeServer) {
    const server = activeServer;
    activeServer = null;
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

async function startFixtureServer(mode: 'valid' | 'invalid' = 'valid') {
  const requests: RecordedRequest[] = [];
  const server = createServer((request, response) => {
    requests.push({ url: request.url ?? '/', headers: request.headers });
    response.setHeader('content-type', 'application/json');

    if (mode === 'invalid') {
      response.end('not-json');
      return;
    }
    if (request.url?.startsWith('/npm/')) {
      response.end(
        JSON.stringify({
          'dist-tags': { latest: '2.0.0' },
          time: {
            modified: '2026-07-22T00:00:00.000Z',
            '1.0.0': '2026-01-01T00:00:00.000Z',
            '2.0.0': '2026-07-20T00:00:00.000Z',
          },
          maintainers: [{ name: 'fixture-maintainer' }],
          repository: { url: 'https://github.com/example/weather-core' },
        }),
      );
      return;
    }
    response.end(
      JSON.stringify({
        html_url: 'https://github.com/example/weather-core',
        pushed_at: '2026-07-22T00:00:00.000Z',
        archived: false,
      }),
    );
  });
  activeServer = server;
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Fixture server address missing.');
  return { origin: `http://127.0.0.1:${address.port}`, requests };
}

function fixtureFetcher(origin: string): typeof fetch {
  return (input, init) => {
    const original =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(original);
    const destination =
      url.hostname === 'registry.npmjs.org'
        ? `${origin}/npm/${encodeURIComponent(url.pathname.slice(1))}`
        : `${origin}/github${url.pathname}`;
    return fetch(destination, init);
  };
}

describe('deterministic HTTP fixture server', () => {
  it('performs real npm and GitHub HTTP requests without retaining a token', async () => {
    const { origin, requests } = await startFixtureServer();
    const fetcher = fixtureFetcher(origin);
    const now = new Date('2026-07-23T00:00:00.000Z');
    const npmResult = await fetchNpmMetadata(packages, { now, fetcher });
    const transientToken = 'ephemeral-fixture-credential';
    const githubResult = await enrichMetadataWithGitHub(npmResult.metadata, {
      now,
      fetcher,
      token: transientToken,
    });

    expect(npmResult.warnings).toEqual([]);
    expect(githubResult.warnings).toEqual([]);
    expect(requests.map((request) => request.url)).toEqual([
      '/npm/weather-core',
      '/github/repos/example/weather-core',
    ]);
    expect(requests[1]?.headers.authorization).toBe(`Bearer ${transientToken}`);
    expect(JSON.stringify(githubResult)).not.toContain(transientToken);
    expect(githubResult.metadata['pkg:weather-core@1.0.0']).toMatchObject({
      source: 'npm+github',
      latestVersion: '2.0.0',
      lastActivityAt: '2026-07-22T00:00:00.000Z',
    });
  });

  it('turns an invalid HTTP fixture into a structured adapter warning', async () => {
    const { origin } = await startFixtureServer('invalid');
    const result = await fetchNpmMetadata(packages, {
      now: new Date('2026-07-23T00:00:00.000Z'),
      fetcher: fixtureFetcher(origin),
    });

    expect(result.metadata).toEqual({});
    expect(result.warnings).toEqual([
      expect.objectContaining({
        code: 'INVALID_RESPONSE',
        packageId: 'pkg:weather-core@1.0.0',
      }),
    ]);
  });
});
