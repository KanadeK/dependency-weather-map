export { readBrowserFixture, readBrowserLockfile, type BrowserTextFile } from './browser';
export {
  FileAdapterError,
  readFixtureMetadataFromDisk,
  readLockfileFromDisk,
  type TextReader,
} from './file';
export { FixtureFormatError, parseFixtureMetadata } from './fixture';
export { enrichMetadataWithGitHub, type GitHubAdapterOptions } from './github';
export { fetchNpmMetadata, type NpmAdapterOptions } from './npm';
export type * from './types';
