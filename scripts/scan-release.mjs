import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { capture } from './process-utils.mjs';

const projectRoot = path.resolve(import.meta.dirname, '..');
const listed = await capture(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  { cwd: projectRoot },
);
const files = listed.stdout.split('\0').filter(Boolean);
const binaryExtensions = new Set([
  '.gif',
  '.ico',
  '.jpeg',
  '.jpg',
  '.pdf',
  '.png',
  '.webp',
  '.woff',
  '.woff2',
]);
const unfinishedMarkers = [
  ['TO', 'DO'].join(''),
  ['FIX', 'ME'].join(''),
  ['T', 'BD'].join(''),
  ['X', 'XX'].join(''),
];
const credentialPatterns = [
  new RegExp(['gh', 'p_[A-Za-z0-9]{30,}'].join(''), 'g'),
  new RegExp(['github_', 'pat_[A-Za-z0-9_]{30,}'].join(''), 'g'),
  new RegExp(['A', 'KIA[0-9A-Z]{16}'].join(''), 'g'),
  new RegExp(['BEGIN ', '(?:RSA |EC |OPENSSH )?', 'PRIVATE KEY'].join(''), 'g'),
];
const findings = [];

for (const relativeFile of files) {
  const normalized = relativeFile.replaceAll('\\', '/');
  const basename = path.posix.basename(normalized);
  if (basename === '.env' || basename.startsWith('.env.')) {
    if (basename !== '.env.example') findings.push(`${normalized}: environment file`);
    continue;
  }
  if (binaryExtensions.has(path.extname(normalized).toLowerCase())) continue;
  const buffer = await readFile(path.join(projectRoot, relativeFile));
  if (buffer.includes(0)) continue;
  const text = buffer.toString('utf8');
  const lines = text.split(/\r?\n/);
  const scanUnfinishedMarkers = path.posix.basename(normalized) !== 'package-lock.json';
  lines.forEach((line, index) => {
    if (scanUnfinishedMarkers && unfinishedMarkers.some((marker) => line.includes(marker))) {
      findings.push(`${normalized}:${index + 1}: unfinished marker`);
    }
    if (
      credentialPatterns.some((pattern) => {
        pattern.lastIndex = 0;
        return pattern.test(line);
      })
    ) {
      findings.push(`${normalized}:${index + 1}: possible credential`);
    }
  });
}

if (findings.length > 0) {
  process.stderr.write(`Release scan failed:\n${findings.join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Release scan passed for ${files.length} tracked or unignored files.\n`);
}
