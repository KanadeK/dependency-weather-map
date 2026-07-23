import { describe, expect, it } from 'vitest';

import { readBrowserFixture, readBrowserLockfile } from '../../src/adapters/browser';

describe('browser file adapter', () => {
  it('uses the selected file name and contents without network access', async () => {
    const lockfile = {
      name: 'package-lock.json',
      text: () =>
        Promise.resolve(
          JSON.stringify({
            name: 'browser-sample',
            version: '1.0.0',
            lockfileVersion: 3,
            packages: {
              '': { name: 'browser-sample', version: '1.0.0' },
            },
          }),
        ),
    };
    const fixture = {
      name: 'metadata.json',
      text: () =>
        Promise.resolve(
          JSON.stringify({
            schemaVersion: '1.0',
            license: 'MIT',
            observedAt: '2026-07-20T00:00:00.000Z',
            packages: {},
          }),
        ),
    };

    const [snapshot, metadata] = await Promise.all([
      readBrowserLockfile(lockfile),
      readBrowserFixture(fixture),
    ]);

    expect(snapshot.rootId).toBe('root:browser-sample@1.0.0');
    expect(metadata).toEqual({});
  });
});
