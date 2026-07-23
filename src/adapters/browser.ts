import type { EcosystemSnapshot, MetadataMap } from '../core/model';
import { parseLockfile } from '../core/parse';
import { parseFixtureMetadata } from './fixture';

export interface BrowserTextFile {
  name: string;
  text(): Promise<string>;
}

export async function readBrowserLockfile(file: BrowserTextFile): Promise<EcosystemSnapshot> {
  return parseLockfile(file.name, await file.text());
}

export async function readBrowserFixture(file: BrowserTextFile): Promise<MetadataMap> {
  return parseFixtureMetadata(await file.text());
}
