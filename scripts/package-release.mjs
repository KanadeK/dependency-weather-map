import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { capture, npmCommand, run } from './process-utils.mjs';

const projectRoot = path.resolve(import.meta.dirname, '..');
const manifest = JSON.parse(await readFile(path.join(projectRoot, 'package.json'), 'utf8'));
const releaseDirectory = path.join(projectRoot, 'dist-release');
const webArchiveName = `${manifest.name}-${manifest.version}-web.tar.gz`;
const cliArchiveName = `${manifest.name}-${manifest.version}-node-cli.tgz`;
const webArchive = path.join(releaseDirectory, webArchiveName);
const cliArchive = path.join(releaseDirectory, cliArchiveName);
const packageCache = path.join(releaseDirectory, '.npm-cache');

await rm(releaseDirectory, { recursive: true, force: true });
await mkdir(releaseDirectory, { recursive: true });

await run(npmCommand, ['run', 'build'], { cwd: projectRoot });
await run(npmCommand, ['run', 'build:cli'], { cwd: projectRoot });
await run('tar', ['-czf', webArchive, '-C', path.join(projectRoot, 'dist'), '.'], {
  cwd: projectRoot,
});

const packed = await capture(
  npmCommand,
  [
    'pack',
    '--json',
    '--ignore-scripts',
    '--cache',
    packageCache,
    '--pack-destination',
    releaseDirectory,
  ],
  { cwd: projectRoot },
);
const packResult = JSON.parse(packed.stdout);
if (!Array.isArray(packResult) || packResult.length !== 1 || !packResult[0]?.filename) {
  throw new Error(`Unexpected npm pack response: ${packed.stdout}`);
}
await rename(path.join(releaseDirectory, packResult[0].filename), cliArchive);
await rm(packageCache, { recursive: true, force: true });

async function sha256(file) {
  return createHash('sha256')
    .update(await readFile(file))
    .digest('hex');
}

const checksumLines = [];
for (const [name, file] of [
  [cliArchiveName, cliArchive],
  [webArchiveName, webArchive],
]) {
  checksumLines.push(`${await sha256(file)}  ${name}`);
}
await writeFile(
  path.join(releaseDirectory, 'SHA256SUMS.txt'),
  `${checksumLines.join('\n')}\n`,
  'utf8',
);

process.stdout.write(
  `Created ${webArchiveName}, ${cliArchiveName}, and SHA256SUMS.txt in dist-release.\n`,
);
