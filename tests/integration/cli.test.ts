import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { afterEach, describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
const projectRoot = path.resolve(import.meta.dirname, '../..');
const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dependency-weather-map-'));
  temporaryDirectories.push(directory);
  return directory;
}

function cliArguments(...arguments_: string[]): string[] {
  return ['--import', 'tsx', path.join(projectRoot, 'src', 'cli', 'index.ts'), ...arguments_];
}

describe('Node CLI process boundary', () => {
  it('reads committed files and writes four verified artifacts to a temporary directory', async () => {
    const temporary = await temporaryDirectory();
    const output = path.join(temporary, 'report');
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      cliArguments(
        'analyze',
        path.join(projectRoot, 'examples', 'healthy', 'package-lock.json'),
        '--metadata',
        path.join(projectRoot, 'examples', 'healthy', 'metadata.json'),
        '--clock',
        '2026-07-23T00:00:00.000Z',
        '--output',
        output,
      ),
      { cwd: projectRoot, encoding: 'utf8' },
    );

    expect(stderr).toBe('');
    expect(stdout).toContain('Analyzed 7 packages. clear conditions at 14.3 risk.');
    const analysis = JSON.parse(await readFile(path.join(output, 'analysis.json'), 'utf8')) as {
      generatedAt: string;
      summary: { weather: string; overallRisk: number };
    };
    expect(analysis).toMatchObject({
      generatedAt: '2026-07-23T00:00:00.000Z',
      summary: { weather: 'clear', overallRisk: 14.3 },
    });
    await expect(readFile(path.join(output, 'sbom.cdx.json'), 'utf8')).resolves.toContain(
      '"bomFormat": "CycloneDX"',
    );
    await expect(readFile(path.join(output, 'upgrade-plan.json'), 'utf8')).resolves.toContain(
      '"schemaVersion": "1.0"',
    );
    await expect(readFile(path.join(output, 'report.html'), 'utf8')).resolves.toContain(
      '<h1>Clear conditions</h1>',
    );
  });

  it('exits nonzero for a missing input and does not create an output directory', async () => {
    const temporary = await temporaryDirectory();
    const output = path.join(temporary, 'report');

    await expect(
      execFileAsync(
        process.execPath,
        cliArguments('analyze', path.join(temporary, 'missing.json'), '--output', output),
        { cwd: projectRoot, encoding: 'utf8' },
      ),
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining('lockfile file missing.json was not found.'),
    });
    await expect(readFile(path.join(output, 'analysis.json'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });
});
