# Changelog

All notable changes to Dependency Weather Map are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-07-27

- Establish the repository, deterministic quality gates, and public project policies.
- Parse npm, pnpm, and Python requirement inputs into one validated dependency graph.
- Score activity, staleness, breaking changes, release pressure, criticality, and uncertainty with
  an injected clock and visible formulas.
- Propagate critical dependency changes through upstream paths with deterministic graph tests.
- Add deterministic fixture, disk, browser, npm registry, and optional GitHub metadata adapters.
- Add three synthetic ecosystems whose measured conditions progress from clear to breezy to rain.
- Export CycloneDX-style SBOM JSON and prioritized upgrade plans from the analyzed graph.
- Deliver a local-first React and D3 interface with real file input, keyboard-selectable nodes,
  factor inspection, responsive layout, theme support, and three analysis-backed downloads.
- Deliver a Node CLI that writes analysis JSON, CycloneDX, an upgrade plan, and an escaped HTML
  report, with optional npm and GitHub enrichment.
- Cover real files, temporary CLI installations, local HTTP fixtures, failures, privacy boundaries,
  1,000-package performance, and six end-to-end browser workflows.
- Document the architecture, privacy model, reproducible examples, benchmark, release process, and
  complete English and Chinese usage guides.
- Generate desktop and mobile screenshots from the current Version storm runtime.
- Add CI, security audit, Pages deployment, reproducible release assets, SHA-256 checksums, and
  clean-install verification for the Web bundle and Node CLI.
- Update the lint and coverage toolchain to remove high-severity dependency audit findings.

### Fixed

- Remove a Node-only path dependency from the browser lockfile parser.
- Use cursor queues and predecessor maps to avoid repeated graph-array shifting and path copying.
- Correct singular “one major line” score explanations.
- Isolate the Playwright Vite server in a managed test fixture so Windows test runs exit cleanly and
  never reuse an unrelated local service.
