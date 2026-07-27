import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';

import { chromium } from '@playwright/test';

import { capture, npmCommand, run } from './process-utils.mjs';

const projectRoot = path.resolve(import.meta.dirname, '..');
const manifest = JSON.parse(await readFile(path.join(projectRoot, 'package.json'), 'utf8'));
const releaseDirectory = path.join(projectRoot, 'dist-release');
const webArchiveName = `${manifest.name}-${manifest.version}-web.tar.gz`;
const cliArchiveName = `${manifest.name}-${manifest.version}-node-cli.tgz`;
const webArchive = path.join(releaseDirectory, webArchiveName);
const cliArchive = path.join(releaseDirectory, cliArchiveName);
const temporaryRoot = await mkdtemp(path.join(os.tmpdir(), 'dependency-weather-map-package-'));

function sha256(content) {
  return createHash('sha256').update(content).digest('hex');
}

function assertSafeEntries(entries, archiveName) {
  const disallowed =
    /(^|\/)(?:\.env(?:\.|$)|node_modules|coverage|playwright-report|test-results|\.vite)(?:\/|$)/i;
  for (const entry of entries) {
    const normalized = entry.replaceAll('\\', '/');
    if (
      normalized.startsWith('/') ||
      /^[A-Za-z]:\//.test(normalized) ||
      normalized.split('/').includes('..') ||
      disallowed.test(normalized)
    ) {
      throw new Error(`Unsafe or private path in ${archiveName}: ${entry}`);
    }
  }
}

function contentType(file) {
  const extension = path.extname(file);
  return (
    {
      '.css': 'text/css; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.map': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.svg': 'image/svg+xml',
    }[extension] ?? 'application/octet-stream'
  );
}

async function startStaticServer(directory) {
  const root = path.resolve(directory);
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const file = path.resolve(root, `.${requested}`);
      if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
        response.writeHead(403).end('Forbidden');
        return;
      }
      const information = await stat(file);
      const finalFile = information.isDirectory() ? path.join(file, 'index.html') : file;
      response.writeHead(200, {
        'Content-Type': contentType(finalFile),
        'Cache-Control': 'no-store',
      });
      response.end(await readFile(finalFile));
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Static verification server did not expose a TCP address.');
  }
  return {
    server,
    url: `http://127.0.0.1:${address.port}/`,
  };
}

async function closeServer(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

let browser;
let staticServer;
try {
  const expectedChecksums = new Map();
  const checksumText = await readFile(path.join(releaseDirectory, 'SHA256SUMS.txt'), 'utf8');
  for (const line of checksumText.trim().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64}) {2}(.+)$/.exec(line);
    if (!match) throw new Error(`Invalid checksum line: ${line}`);
    expectedChecksums.set(match[2], match[1]);
  }
  for (const [name, file] of [
    [cliArchiveName, cliArchive],
    [webArchiveName, webArchive],
  ]) {
    const actual = sha256(await readFile(file));
    if (expectedChecksums.get(name) !== actual) {
      throw new Error(`SHA-256 mismatch for ${name}.`);
    }
  }
  if (expectedChecksums.size !== 2) {
    throw new Error('SHA256SUMS.txt must describe exactly the Web and Node CLI archives.');
  }

  for (const [name, archive] of [
    [webArchiveName, webArchive],
    [cliArchiveName, cliArchive],
  ]) {
    const listing = await capture('tar', ['-tzf', archive], { cwd: projectRoot });
    const entries = listing.stdout.split(/\r?\n/).filter(Boolean);
    if (entries.length === 0) throw new Error(`${name} is empty.`);
    assertSafeEntries(entries, name);
  }

  const webDirectory = path.join(temporaryRoot, 'web');
  await mkdir(webDirectory);
  await run('tar', ['-xzf', webArchive, '-C', webDirectory], { cwd: projectRoot });
  staticServer = await startStaticServer(webDirectory);
  browser = await chromium.launch();
  const page = await browser.newPage();
  const browserErrors = [];
  const externalRequests = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  page.on('request', (request) => {
    const target = new URL(request.url());
    if (target.hostname !== '127.0.0.1') externalRequests.push(request.url());
  });
  await page.goto(staticServer.url, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Version storm/ }).click();
  await page.getByText('54.8', { exact: true }).first().waitFor();
  if (browserErrors.length > 0) {
    throw new Error(`Packaged Web runtime errors: ${browserErrors.join(' | ')}`);
  }
  if (externalRequests.length > 0) {
    throw new Error(`Packaged Web runtime made external requests: ${externalRequests.join(', ')}`);
  }
  await browser.close();
  browser = undefined;
  await closeServer(staticServer.server);
  staticServer = undefined;

  const cliProject = path.join(temporaryRoot, 'node-client');
  await mkdir(cliProject);
  await writeFile(
    path.join(cliProject, 'package.json'),
    `${JSON.stringify({ name: 'package-verifier', private: true, type: 'module' }, null, 2)}\n`,
    'utf8',
  );
  await run(
    npmCommand,
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--cache',
      path.join(temporaryRoot, 'npm-cache'),
      cliArchive,
    ],
    { cwd: cliProject },
  );

  const binFile =
    process.platform === 'win32'
      ? path.join(cliProject, 'node_modules', '.bin', 'dependency-weather-map.cmd')
      : path.join(cliProject, 'node_modules', '.bin', 'dependency-weather-map');
  await access(binFile);
  const installedCli = path.join(cliProject, 'node_modules', manifest.name, 'dist-cli', 'cli.js');
  const versionResult = await capture(process.execPath, [installedCli, '--version'], {
    cwd: cliProject,
  });
  if (versionResult.stdout.trim() !== manifest.version) {
    throw new Error(`Installed CLI reported ${versionResult.stdout.trim()}.`);
  }

  const reportDirectory = path.join(cliProject, 'report');
  await run(
    process.execPath,
    [
      installedCli,
      'analyze',
      path.join(projectRoot, 'examples', 'healthy', 'package-lock.json'),
      '--metadata',
      path.join(projectRoot, 'examples', 'healthy', 'metadata.json'),
      '--clock',
      '2026-07-23T00:00:00.000Z',
      '--output',
      reportDirectory,
    ],
    { cwd: cliProject },
  );
  for (const file of ['analysis.json', 'sbom.cdx.json', 'upgrade-plan.json', 'report.html']) {
    await access(path.join(reportDirectory, file));
  }

  await run(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      "import { weatherForRisk, APP_VERSION } from 'dependency-weather-map'; if (weatherForRisk(54.8) !== 'rain' || APP_VERSION !== '0.1.0') process.exit(1);",
    ],
    { cwd: cliProject },
  );

  process.stdout.write(
    `Verified checksums, archive hygiene, Web runtime, installed CLI, and public API for ${manifest.version}.\n`,
  );
} finally {
  if (browser) await browser.close();
  if (staticServer) await closeServer(staticServer.server);
  await rm(temporaryRoot, { recursive: true, force: true });
}
