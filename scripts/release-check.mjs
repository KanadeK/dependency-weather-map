import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { capture, npmCommand, run } from './process-utils.mjs';

const projectRoot = path.resolve(import.meta.dirname, '..');
const expected = {
  name: 'KanadeK',
  email: '121669563+KanadeK@users.noreply.github.com',
};
const manifest = JSON.parse(await readFile(path.join(projectRoot, 'package.json'), 'utf8'));

async function assertClean(label) {
  const status = await capture('git', ['status', '--porcelain'], { cwd: projectRoot });
  if (status.stdout.trim()) {
    throw new Error(`${label}: Git worktree is not clean.\n${status.stdout}`);
  }
}

await assertClean('Release gate start');

const versionSource = await readFile(path.join(projectRoot, 'src', 'core', 'version.ts'), 'utf8');
const versionMatch = /APP_VERSION\s*=\s*'([^']+)'/.exec(versionSource);
if (!versionMatch || versionMatch[1] !== manifest.version) {
  throw new Error('package.json and APP_VERSION do not match.');
}
const exportSource = await readFile(path.join(projectRoot, 'src', 'core', 'export.ts'), 'utf8');
if (!exportSource.includes('version: APP_VERSION')) {
  throw new Error('CycloneDX tool metadata is not sourced from APP_VERSION.');
}
const changelog = await readFile(path.join(projectRoot, 'CHANGELOG.md'), 'utf8');
const escapedVersion = manifest.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
if (!new RegExp(`## \\[${escapedVersion}\\] - \\d{4}-\\d{2}-\\d{2}`).test(changelog)) {
  throw new Error(`CHANGELOG.md has no dated ${manifest.version} release.`);
}

for (const file of [
  `${manifest.name}-${manifest.version}-web.tar.gz`,
  `${manifest.name}-${manifest.version}-node-cli.tgz`,
  'SHA256SUMS.txt',
]) {
  await access(path.join(projectRoot, 'dist-release', file));
}

const identities = await capture('git', ['log', '--format=%an%x09%ae%x09%cn%x09%ce'], {
  cwd: projectRoot,
});
for (const line of identities.stdout.trim().split(/\r?\n/)) {
  const [authorName, authorEmail, committerName, committerEmail] = line.split('\t');
  if (
    authorName !== expected.name ||
    authorEmail !== expected.email ||
    committerName !== expected.name ||
    committerEmail !== expected.email
  ) {
    throw new Error(`Unexpected commit identity: ${line}`);
  }
}
const messages = await capture('git', ['log', '--format=%B%x00'], { cwd: projectRoot });
if (messages.stdout.toLowerCase().includes('co-authored-by:')) {
  throw new Error('A commit contains a co-author trailer.');
}

await run(npmCommand, ['run', 'scan:release'], { cwd: projectRoot });
await run(npmCommand, ['run', 'audit:dependencies'], { cwd: projectRoot });
await run(npmCommand, ['run', 'verify'], { cwd: projectRoot });
await run(npmCommand, ['run', 'package:verify'], { cwd: projectRoot });
await assertClean('Release gate end');

process.stdout.write(
  `Release gate passed for ${manifest.name} ${manifest.version} with clean history and verified artifacts.\n`,
);
