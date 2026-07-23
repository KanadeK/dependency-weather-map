# Dependency Weather Map

[简体中文](README.zh-CN.md)

[![CI](https://github.com/KanadeK/dependency-weather-map/actions/workflows/ci.yml/badge.svg)](https://github.com/KanadeK/dependency-weather-map/actions/workflows/ci.yml)
[![Security](https://github.com/KanadeK/dependency-weather-map/actions/workflows/security.yml/badge.svg)](https://github.com/KanadeK/dependency-weather-map/actions/workflows/security.yml)
[![Release](https://img.shields.io/github/v/release/KanadeK/dependency-weather-map)](https://github.com/KanadeK/dependency-weather-map/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-087d63.svg)](LICENSE)

**Status: v0.1.0**

Dependency Weather Map turns a lockfile and optional package metadata into an explainable ecosystem
forecast. It shows activity, version drift, release pressure, critical paths, missing evidence, and
upgrade priorities without turning maintainers into a score.

![Dependency Weather Map analyzing the version-storm fixture](docs/assets/dependency-weather-map-desktop.png)

- **Local first:** browser analysis makes no network requests and never uploads the selected file.
- **Explainable:** every weather condition carries visible factors, uncertainty, and an upstream
  dependency path.
- **Portable:** export the complete analysis, a CycloneDX 1.6 SBOM, and a prioritized upgrade plan.

## Quick start

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/KanadeK/dependency-weather-map.git
cd dependency-weather-map
npm ci
npm run dev
```

Open the printed local URL and choose one of the three offline scenarios. No account, token, or
hosted service is required.

The same real analysis is available from the CLI:

```bash
npm run cli -- analyze examples/version-storm/pnpm-lock.yaml \
  --metadata examples/version-storm/metadata.json \
  --clock 2026-07-23T00:00:00.000Z \
  --output demo-output/version-storm
```

```text
Analyzed 7 packages. rain conditions at 54.8 risk.
Wrote report artifacts to .../demo-output/version-storm
```

The command writes `analysis.json`, `sbom.cdx.json`, `upgrade-plan.json`, and `report.html`.

> Privacy boundary: a lockfile can reveal private package names. Browser analysis stays on the
> device. CLI network enrichment is disabled unless `--online` is supplied. Read
> [Privacy and security](docs/PRIVACY_AND_SECURITY.md) before enriching a private dependency graph.

## What it does

### Inputs

- npm `package-lock.json` v1 and v3
- pnpm lockfiles v6 and v9
- Python `requirements.txt` and `requirements.in`
- optional deterministic metadata fixtures
- optional npm registry metadata and GitHub repository activity from the CLI

### Analysis

The validated graph is built with Graphology. Each package receives:

- activity and release-cadence signals;
- maintenance, staleness, version-lag, and release-pressure factors;
- graph criticality and dependent count;
- uncertainty and confidence derived from missing fields;
- own risk and propagated upstream exposure; and
- a weather condition: Clear, Breezy, Rain, or Storm.

Risk is a project-planning heuristic, not a vulnerability verdict or a judgment about a person.
The formulas are displayed in the UI and recorded in every JSON analysis.

| Weather | Risk range | Interpretation                                      |
| ------- | ---------: | --------------------------------------------------- |
| Clear   |     0-24.9 | Low measured exposure in the supplied snapshot      |
| Breezy  |    25-44.9 | Review central dependencies and evidence gaps       |
| Rain    |    45-69.9 | Prioritize exposed version or maintenance changes   |
| Storm   |     70-100 | High combined exposure deserves immediate attention |

### Outputs

- interactive D3 dependency weather map;
- ranked upstream critical paths;
- factor-by-factor package inspector;
- analysis JSON with formulas and missing-data fields;
- CycloneDX 1.6 SBOM JSON; and
- prioritized upgrade plan with estimated risk reduction.

## Web interface

The browser application ships three synthetic, MIT-licensed scenarios:

1. **Healthy harbor:** recent activity, current versions, and distributed maintenance capacity.
2. **Single-point front:** shared dependencies concentrate upstream exposure.
3. **Version storm:** major-version drift and release bursts affect central packages.

You can also select a supported lockfile and an optional metadata fixture. Both files are read with
the browser File API. Select a graph node with a pointer, `Tab`, `Enter`, or `Space`; download
buttons always export the analysis currently visible.

Reproduce the committed screenshots:

```bash
npm run demo:capture
```

The script starts the real Vite application, selects Version storm, verifies that the page emitted
no errors, and writes desktop and mobile PNG files to `docs/assets/`.

## CLI

```text
dependency-weather-map analyze <lockfile> [options]

--metadata <file>          deterministic fixture metadata
--output, -o <directory>  artifact directory
--online                   opt in to npm registry requests
--github-token-env <name> read a GitHub token from the named environment variable
--clock <ISO date>         fixed analysis clock for reproducibility
--stdout                   also print full analysis JSON
--help                     usage
--version                  version
```

CLI errors use a nonzero exit code. File errors expose only the basename, network failures become
structured warnings, and token values are never included in returned metadata or output artifacts.

Online npm example:

```bash
npm run cli -- analyze package-lock.json --online --output dependency-weather-report
```

GitHub enrichment is optional and only runs against repository URLs already discovered in metadata:

```bash
export DWM_GITHUB_TOKEN="your short-lived token"
npm run cli -- analyze package-lock.json \
  --online \
  --github-token-env DWM_GITHUB_TOKEN
```

Use the narrowest token scope available. Do not place a token in a command argument or fixture.

## Library API

The release tarball exposes the pure domain API separately from the CLI. It has no implicit network
access and requires an explicit clock:

```ts
import {
  analyzeSnapshot,
  createCycloneDxSbom,
  createUpgradePlan,
  parseLockfile,
} from 'dependency-weather-map';

const snapshot = parseLockfile('package-lock.json', lockfileText);
const analysis = analyzeSnapshot(snapshot, metadataByPackageId, {
  now: new Date('2026-07-23T00:00:00.000Z'),
});

const sbom = createCycloneDxSbom(analysis);
const plan = createUpgradePlan(analysis);
```

Validated input and output schemas use a `schemaVersion`. Backward-incompatible schema changes will
require a new major release.

## Reproducible example

The fixed Version storm input produces these current results:

| Result                | Value |
| --------------------- | ----: |
| Packages              |     7 |
| Direct dependencies   |     3 |
| Overall risk          |  54.8 |
| Weather               |  Rain |
| Average confidence    |   95% |
| Upgrade actions       |     7 |
| Major-version actions |     5 |
| CycloneDX components  |     7 |

The clock and metadata snapshot are fixed, so tests, CLI output, screenshots, and documentation use
the same numbers. See [Reproducible examples](examples/README.md) for data licensing and scenario
details.

## Architecture

```text
lockfile -> parser + Zod validation -> ecosystem snapshot
metadata -> deterministic or opt-in adapters -> metadata map
snapshot + metadata + clock -> pure scoring and graph analysis
analysis -> Web UI | HTML report | JSON | CycloneDX | upgrade plan
```

The core does not import React, browser APIs, file I/O, or network clients. Adapters convert external
data into core types, and both interfaces call the same analysis and export functions.

Read [Architecture](docs/ARCHITECTURE.md) for module boundaries, formulas, propagation behavior,
error handling, complexity, and schema decisions.

## Development and testing

```bash
npm ci
npm run format
npm run lint
npm run typecheck
npm run test:coverage
npm run test:e2e
npm run build
```

Current local acceptance:

- 45 Vitest tests across 16 files;
- 6 meaningful Chromium E2E paths;
- 91.61% overall line coverage;
- 95.77% core line coverage; and
- 100% line coverage for graph and scoring modules.

Tests use committed files, temporary directories, a deterministic local HTTP server, fixed clocks,
and a programmatically managed Vite server. They do not depend on external APIs.

Run repeatable performance probes:

```bash
npm run benchmark
npm run build
npm run benchmark:web
```

See [Benchmark](docs/BENCHMARK.md) for the recorded machine, graph sizes, production-preview timing,
and interpretation.

## Privacy and security

- Browser input stays in memory and makes no external request.
- Pages deploys only repository-owned synthetic fixtures.
- CLI online adapters are explicit opt-ins.
- GitHub credentials are read from a named environment variable and used only in request headers.
- Repository URLs are stripped of user info, query strings, fragments, and unsupported schemes
  before export.
- Missing evidence raises uncertainty instead of being treated as healthy.
- Output artifacts may contain package names and versions. Protect them like the source lockfile.

For the threat model, data-flow table, tested controls, and reporting path, read
[Privacy and security](docs/PRIVACY_AND_SECURITY.md) and [Security policy](SECURITY.md).

## Non-goals and known limits

Dependency Weather Map is not:

- a vulnerability database or replacement for OSV, Dependabot, or an SBOM scanner;
- a maintainer reputation, identity, or trust-ranking system;
- a license-compliance engine;
- a package resolver that executes install scripts;
- a registry-wide surveillance service; or
- proof that an upgrade is safe.

v0.1.0 does not query PyPI metadata, parse monorepo workspace semantics beyond the root importer,
model peer-dependency conflicts, or render very large graphs with virtualization. Core analysis is
tested at 1,000 packages; the interactive map is designed for review-sized lockfiles.

## Differentiation

A public-repository sample scan found no active project with the same name and a highly isomorphic
feature set. This is a scoped observation, not a claim of global uniqueness.

Adjacent projects tend to focus on one area: graph drawing, registry-wide health, SBOM governance,
or version lag. This project joins a narrower set of capabilities into a local-first, explainable
workflow with missing-data uncertainty, upstream risk propagation, and both SBOM and upgrade-plan
exports. See [Competitor scan](docs/COMPETITOR_SCAN.md) for the 12-repository sample and dated
evidence.

## Roadmap

The next minor milestone may add:

- PyPI metadata enrichment for requirements inputs;
- workspace-aware npm and pnpm root selection;
- graph filtering and virtualization for larger lockfiles;
- user-supplied scoring profiles with schema validation; and
- SARIF or CI policy output without changing the explainable core.

Security fixes and correctness regressions take priority over new scoring factors.

## Contributing

Read [Contributing](CONTRIBUTING.md), create a focused branch, and add real success and failure
tests. Domain behavior belongs in `src/core`; external formats and I/O belong in `src/adapters`.

Please do not contribute scraped personal data, credentials, maintainer labels, or opaque risk
models.

## FAQ

### Does Rain mean a package is insecure?

No. Weather summarizes version, activity, release, criticality, and uncertainty signals in the
provided snapshot. Use a vulnerability database for known CVEs and advisories.

### Does the tool score maintainers?

No. It may use aggregate maintainer count as one project-level concentration signal, but it does
not collect identities or assign a label to a person.

### Can I use it with private packages?

Yes, offline browser analysis can parse package names without uploading them. Do not enable online
enrichment unless sending those names to the npm registry is acceptable. Protect generated reports.

### Why is confidence low after I upload only a lockfile?

The structure is known, but release and maintenance observations are missing. The model represents
that gap as uncertainty. Add a fixture or explicitly use CLI enrichment.

### Are results deterministic?

Yes when the lockfile, metadata, and injected clock are the same. Live registry data naturally
changes over time, so use `--clock` and saved fixtures for audits and tests.

### Why are only eight critical paths returned?

The analysis ranks and limits the review list to keep the interface actionable. The full graph,
nodes, scores, and edges remain in `analysis.json`.

## License

[MIT](LICENSE). Synthetic examples and generated screenshots are covered by the same license.
