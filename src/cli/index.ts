#!/usr/bin/env node

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

import {
  enrichMetadataWithGitHub,
  fetchNpmMetadata,
  readFixtureMetadataFromDisk,
  readLockfileFromDisk,
  type AdapterWarning,
} from '../adapters';
import { analyzeSnapshot, createCycloneDxSbom, createUpgradePlan, type MetadataMap } from '../core';
import { APP_VERSION } from '../core/version';
import { renderHtmlReport } from './report';

const HELP = `Dependency Weather Map ${APP_VERSION}

Usage:
  dependency-weather-map analyze <lockfile> [options]

Options:
  --metadata <file>          Read deterministic fixture metadata from JSON
  --output, -o <directory>  Output directory (default: dependency-weather-report)
  --online                   Fetch current npm registry metadata
  --github-token-env <name> Enrich npm repository data using a token environment variable
  --clock <ISO date>         Analysis clock for reproducible results
  --stdout                   Also print full analysis JSON to stdout
  --help, -h                 Show this help
  --version, -v              Show the version

Supported lockfiles:
  package-lock.json, pnpm-lock.yaml, requirements.txt, requirements.in
`;

function parseClock(value: string | undefined): Date {
  const now = value ? new Date(value) : new Date();
  if (!Number.isFinite(now.getTime())) {
    throw new Error(`Invalid --clock value: ${value ?? ''}`);
  }
  return now;
}

function serialize(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function printWarnings(warnings: AdapterWarning[]): void {
  for (const warning of warnings) {
    process.stderr.write(
      `[${warning.adapter}:${warning.code}] ${warning.packageName}: ${warning.message}\n`,
    );
  }
}

async function run(): Promise<void> {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    strict: true,
    options: {
      metadata: { type: 'string' },
      output: { type: 'string', short: 'o' },
      online: { type: 'boolean', default: false },
      'github-token-env': { type: 'string' },
      clock: { type: 'string' },
      stdout: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });

  if (values.version) {
    process.stdout.write(`${APP_VERSION}\n`);
    return;
  }
  if (values.help || positionals.length === 0) {
    process.stdout.write(HELP);
    return;
  }

  const [command, lockfilePath, ...extra] = positionals;
  if (command !== 'analyze' || !lockfilePath || extra.length > 0) {
    throw new Error('Expected: dependency-weather-map analyze <lockfile> [options]');
  }

  const now = parseClock(values.clock);
  const snapshot = await readLockfileFromDisk(lockfilePath);
  let metadata: MetadataMap = values.metadata
    ? await readFixtureMetadataFromDisk(values.metadata)
    : {};
  const warnings: AdapterWarning[] = [];

  if (values.online) {
    if (snapshot.source === 'requirements') {
      process.stderr.write(
        '[npm:UNSUPPORTED] Online enrichment supports npm package-lock and pnpm-lock inputs.\n',
      );
    } else {
      const npmResult = await fetchNpmMetadata(snapshot.packages, { now });
      metadata = { ...metadata, ...npmResult.metadata };
      warnings.push(...npmResult.warnings);
    }
  }

  if (values['github-token-env']) {
    const environmentName = values['github-token-env'];
    const token = process.env[environmentName];
    if (!token) {
      throw new Error(`Environment variable ${environmentName} is not set.`);
    }
    const githubResult = await enrichMetadataWithGitHub(metadata, { now, token });
    metadata = githubResult.metadata;
    warnings.push(...githubResult.warnings);
  }

  printWarnings(warnings);
  const analysis = analyzeSnapshot(snapshot, metadata, { now });
  const sbom = createCycloneDxSbom(analysis);
  const upgradePlan = createUpgradePlan(analysis);
  const outputDirectory = path.resolve(values.output ?? 'dependency-weather-report');
  await mkdir(outputDirectory, { recursive: true });
  await Promise.all([
    writeFile(path.join(outputDirectory, 'analysis.json'), serialize(analysis), 'utf8'),
    writeFile(path.join(outputDirectory, 'sbom.cdx.json'), serialize(sbom), 'utf8'),
    writeFile(path.join(outputDirectory, 'upgrade-plan.json'), serialize(upgradePlan), 'utf8'),
    writeFile(
      path.join(outputDirectory, 'report.html'),
      renderHtmlReport(analysis, upgradePlan),
      'utf8',
    ),
  ]);

  if (values.stdout) {
    process.stdout.write(serialize(analysis));
  } else {
    process.stdout.write(
      `Analyzed ${analysis.summary.packageCount} packages. ${analysis.summary.weather} conditions at ${analysis.summary.overallRisk.toFixed(1)} risk.\n`,
    );
    process.stdout.write(`Wrote report artifacts to ${outputDirectory}\n`);
  }
}

run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown CLI error.';
  process.stderr.write(`dependency-weather-map: ${message}\n`);
  process.exitCode = 1;
});
