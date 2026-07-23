import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  FileAdapterError,
  readFixtureMetadataFromDisk,
  readLockfileFromDisk,
} from '../../src/adapters/file';
import { LockfileParseError } from '../../src/core/parse';

describe('file adapter failures', () => {
  it('reports a missing real file without exposing its absolute directory', async () => {
    const missingPath = path.join(process.cwd(), 'tests', 'fixtures', 'not-present.json');

    await expect(readLockfileFromDisk(missingPath)).rejects.toMatchObject({
      name: 'FileAdapterError',
      code: 'FILE_NOT_FOUND',
      message: 'lockfile file not-present.json was not found.',
    });

    try {
      await readLockfileFromDisk(missingPath);
    } catch (error) {
      expect(String(error)).not.toContain(process.cwd());
    }
  });

  it('maps permission denial from the operating-system boundary', async () => {
    const permissionDeniedReader = () => {
      const error = new Error('sensitive absolute path') as NodeJS.ErrnoException;
      error.code = 'EACCES';
      return Promise.reject(error);
    };

    await expect(
      readFixtureMetadataFromDisk('private-metadata.json', permissionDeniedReader),
    ).rejects.toEqual(
      new FileAdapterError(
        'FILE_PERMISSION',
        'fixture metadata file private-metadata.json could not be read because permission was denied.',
        { cause: expect.any(Error) },
      ),
    );
  });

  it('distinguishes a present but malformed lockfile from a missing file', async () => {
    const invalidJsonReader = () => Promise.resolve('{"lockfileVersion":');
    await expect(
      readLockfileFromDisk('package-lock.json', invalidJsonReader),
    ).rejects.toBeInstanceOf(LockfileParseError);
  });
});
