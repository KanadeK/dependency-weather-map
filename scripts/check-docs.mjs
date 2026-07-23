import { access, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const projectRoot = process.cwd();
const entryFiles = [
  'README.md',
  'README.zh-CN.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'examples/README.md',
];

async function markdownFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'assets') files.push(...(await markdownFiles(target)));
    } else if (entry.name.endsWith('.md')) {
      files.push(target);
    }
  }
  return files;
}

const documents = [
  ...entryFiles.map((file) => path.join(projectRoot, file)),
  ...(await markdownFiles(path.join(projectRoot, 'docs'))),
];
const failures = [];
let checkedLinks = 0;

for (const documentPath of documents) {
  const content = await readFile(documentPath, 'utf8');
  const linkPattern = /!?\[[^\]]*]\(([^)]+)\)/g;
  for (const match of content.matchAll(linkPattern)) {
    const destination = match[1]?.trim();
    if (
      !destination ||
      destination.startsWith('http://') ||
      destination.startsWith('https://') ||
      destination.startsWith('mailto:') ||
      destination.startsWith('#')
    ) {
      continue;
    }
    const pathPart = destination.split('#')[0];
    if (!pathPart) continue;
    checkedLinks += 1;
    const resolved = path.resolve(path.dirname(documentPath), decodeURIComponent(pathPart));
    try {
      await access(resolved);
    } catch {
      failures.push(`${path.relative(projectRoot, documentPath)} -> ${destination}`);
    }
  }
}

const requiredSections = [
  '## What it does',
  '## Web interface',
  '## CLI',
  '## Library API',
  '## Architecture',
  '## Development and testing',
  '## Privacy and security',
  '## Non-goals and known limits',
  '## Roadmap',
  '## Contributing',
  '## FAQ',
];
const englishReadme = await readFile(path.join(projectRoot, 'README.md'), 'utf8');
for (const section of requiredSections) {
  if (!englishReadme.includes(section)) failures.push(`README.md missing ${section}`);
}

for (const imageName of [
  'dependency-weather-map-desktop.png',
  'dependency-weather-map-mobile.png',
]) {
  const imagePath = path.join(projectRoot, 'docs', 'assets', imageName);
  const imageStats = await stat(imagePath);
  if (imageStats.size < 10_000) failures.push(`${imageName} is unexpectedly small`);
}

if (failures.length > 0) {
  process.stderr.write(
    `Documentation check failed:\n${failures.map((item) => `- ${item}`).join('\n')}\n`,
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    `Documentation check passed for ${documents.length} files, ${checkedLinks} relative links, and 2 runtime screenshots.\n`,
  );
}
