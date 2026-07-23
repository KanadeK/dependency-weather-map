# Changelog

All notable changes to Dependency Weather Map are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Establish the repository, deterministic quality gates, and public project policies.
- Parse npm, pnpm, and Python requirement inputs into one validated dependency graph.
- Score activity, staleness, breaking changes, release pressure, criticality, and uncertainty with
  an injected clock and visible formulas.
- Propagate critical dependency changes through upstream paths with deterministic graph tests.
- Add deterministic fixture, disk, browser, npm registry, and optional GitHub metadata adapters.
- Add three synthetic ecosystems whose measured conditions progress from clear to breezy to rain.
- Export CycloneDX-style SBOM JSON and prioritized upgrade plans from the analyzed graph.
