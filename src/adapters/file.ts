import { readFile } from 'node:fs/promises';
import path from 'node:path';

import type { EcosystemSnapshot, MetadataMap } from '../core/model';
import { parseLockfile } from '../core/parse';
import { parseFixtureMetadata } from './fixture';

type FileErrorCode = 'FILE_NOT_FOUND' | 'FILE_PERMISSION' | 'FILE_READ';

export class FileAdapterError extends Error {
  readonly code: FileErrorCode;

  constructor(code: FileErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'FileAdapterError';
    this.code = code;
  }
}

export type TextReader = (filePath: string) => Promise<string>;

const defaultReader: TextReader = async (filePath) => readFile(filePath, 'utf8');

async function readText(
  filePath: string,
  reader: TextReader,
  kind: 'lockfile' | 'fixture metadata',
): Promise<string> {
  try {
    return await reader(filePath);
  } catch (error) {
    const systemError = error as NodeJS.ErrnoException;
    const fileName = path.basename(filePath);
    if (systemError.code === 'ENOENT') {
      throw new FileAdapterError('FILE_NOT_FOUND', `${kind} file ${fileName} was not found.`, {
        cause: error,
      });
    }
    if (systemError.code === 'EACCES' || systemError.code === 'EPERM') {
      throw new FileAdapterError(
        'FILE_PERMISSION',
        `${kind} file ${fileName} could not be read because permission was denied.`,
        { cause: error },
      );
    }
    throw new FileAdapterError('FILE_READ', `${kind} file ${fileName} could not be read.`, {
      cause: error,
    });
  }
}

export async function readLockfileFromDisk(
  filePath: string,
  reader: TextReader = defaultReader,
): Promise<EcosystemSnapshot> {
  const content = await readText(filePath, reader, 'lockfile');
  return parseLockfile(path.basename(filePath), content);
}

export async function readFixtureMetadataFromDisk(
  filePath: string,
  reader: TextReader = defaultReader,
): Promise<MetadataMap> {
  const content = await readText(filePath, reader, 'fixture metadata');
  return parseFixtureMetadata(content);
}
