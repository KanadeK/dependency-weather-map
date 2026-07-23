# Architecture

## Design goals

Dependency Weather Map is structured around four invariants:

1. the domain core can run without React, browser APIs, file I/O, or a network;
2. lockfile and metadata inputs are validated before scoring;
3. time and external observations are explicit inputs; and
4. every visible condition can be traced to factors, missing fields, and a dependency path.

The tool is a planning aid. It must keep project-level dependency evidence separate from judgments
about individual people.

## System map

```mermaid
flowchart LR
  A["Lockfile text"] --> B["Format parser"]
  B --> C["Zod-validated ecosystem snapshot"]
  D["Fixture metadata"] --> E["Metadata map"]
  F["Opt-in npm and GitHub adapters"] --> E
  C --> G["Graphology dependency graph"]
  E --> H["Package scoring"]
  I["Injected clock"] --> H
  G --> H
  H --> J["Exposure propagation and critical paths"]
  J --> K["Ecosystem analysis"]
  K --> L["React and D3 interface"]
  K --> M["CLI HTML and JSON report"]
  K --> N["CycloneDX 1.6 SBOM"]
  K --> O["Upgrade plan"]
```

No adapter can bypass the validated core snapshot or metadata model.

## Repository map

| Path                  | Responsibility                                                                 |
| --------------------- | ------------------------------------------------------------------------------ |
| `src/core/model.ts`   | Zod schemas and public domain types                                            |
| `src/core/parse.ts`   | npm, pnpm, and requirements parsing                                            |
| `src/core/graph.ts`   | Graph construction, depth, criticality, dependents, and shortest paths         |
| `src/core/scoring.ts` | Package factors, uncertainty, confidence, weather thresholds                   |
| `src/core/analyze.ts` | Metadata join, exposure propagation, critical paths, ecosystem summary         |
| `src/core/export.ts`  | CycloneDX document and upgrade-plan construction                               |
| `src/adapters/`       | Browser files, disk files, fixtures, npm, GitHub, and URL sanitization         |
| `src/ui/`             | Deterministic D3 graph layout and weather legend                               |
| `src/App.tsx`         | Browser workspace state, file selection, inspection, and download interactions |
| `src/cli/`            | Node command parsing, artifact writing, and static HTML report                 |
| `tests/unit/`         | Pure rules and adapter contracts                                               |
| `tests/integration/`  | Real files, temporary directories, local HTTP, CLI process, and performance    |
| `tests/e2e/`          | Browser workflows, downloads, keyboard use, privacy, and responsive layout     |

## Core data contracts

### Ecosystem snapshot

`EcosystemSnapshot` is the normalized graph input:

- `schemaVersion`: currently `1.0`;
- `source`: `package-lock`, `pnpm-lock`, or `requirements`;
- `sourceFile`: basename only;
- `rootId`: an ID present in `packages`; and
- `packages`: validated nodes with IDs, versions, kinds, and dependency IDs.

An edge points from a dependent to its dependency. For example:

```text
application -> router -> url-parser
```

This direction makes root-to-package paths readable while inbound ancestors represent packages that
would be affected by a dependency change.

### Metadata map

Metadata is keyed by package ID whenever possible. Analysis falls back to `name@version` and then to
the package name. Each observation records:

- source and observation timestamp;
- installed and latest version;
- last release and activity timestamps;
- 90-day and 365-day release counts;
- aggregate maintainer count;
- sanitized repository URL; and
- archived status.

Nullable fields are intentional. A missing value raises uncertainty instead of becoming a healthy
zero.

### Ecosystem analysis

The result contains:

- scored nodes and dependency edges;
- up to eight ranked critical paths;
- overall risk, confidence, package counts, and weather counts;
- the exact formulas used; and
- a deterministic generation time supplied by the caller.

The root node has no package metadata score. Its exposure is derived from dependency paths.

## Parsing

### npm

The parser supports:

- package-lock v3 `packages` maps;
- legacy package-lock v1 dependency trees;
- production, development, and optional root dependency groups; and
- repeated transitive packages when they resolve to distinct IDs.

References are matched first by exact version and then by a valid semver range. Unsupported or
incomplete edges are not invented.

### pnpm

The parser supports:

- lockfile versions 6 and 9;
- the root importer;
- current package and snapshot keys;
- legacy slash keys; and
- scoped package names and peer suffix removal.

v0.1.0 uses the root importer only. Workspace selection is a future extension.

### Python requirements

Pinned versions are preserved. Unpinned ranges become a package with `version: null`, which raises
uncertainty. Extras and normalized names are supported. Includes, editable installs, URLs, VCS
references, and local paths are rejected because following them could add I/O or execution outside
the declared input.

### Browser-safe filenames

The parser normalizes both `/` and `\` separators without importing `node:path`. This keeps the same
parser usable in Node and in the Vite browser bundle.

## Graph metrics

Graphology stores the directed dependency graph.

For each node:

- `depth` is the shortest root distance;
- `dependentCount` is the number of inbound ancestors;
- `criticality` combines upstream share with a direct-dependency bonus.

Breadth-first searches use cursor-based queues. Shortest paths store predecessor IDs and reconstruct
only the selected path. This avoids repeated array shifts and path copying.

The current metrics are deterministic. Neighbor IDs are sorted before traversal so insertion order
does not change results.

## Scoring model

All factor values and final scores are clamped to `0-100`.

### Activity

```text
activity = 0.68 × activity recency + 0.32 × annual release cadence
```

Recent activity and a sustainable release cadence increase activity. Extremely high cadence does not
automatically imply lower risk because release pressure is modeled separately.

### Own risk

```text
own risk =
  0.20 × maintenance +
  0.22 × staleness +
  0.20 × breaking change +
  0.13 × release pressure +
  0.15 × criticality +
  0.10 × uncertainty
```

The factors are deliberately visible and independently tested.

### Uncertainty

```text
uncertainty = metadata source floor + 80 × missing scoring fields / 7
confidence = 100 - uncertainty
```

Fixture data has the lowest source floor. Live npm and GitHub observations retain a higher floor
because they are point-in-time external data. No metadata produces 100 uncertainty.

### Weather

| Condition | Score             |
| --------- | ----------------- |
| Clear     | `risk < 25`       |
| Breezy    | `25 <= risk < 45` |
| Rain      | `45 <= risk < 70` |
| Storm     | `risk >= 70`      |

These boundaries are presentation labels for a numeric model, not security severities.

## Exposure propagation

Own package risk flows toward dependents through dependency edges:

```text
exposure risk = max(own risk, strongest dependency exposure × 0.72 per edge)
```

The implementation performs a bounded number of deterministic relaxations equal to the package
count. This supports cycles without unbounded iteration. A map provides constant-time access to
package scores during propagation.

The ecosystem score is:

```text
ecosystem risk =
  max(
    root path exposure,
    0.70 × highest package risk + 0.30 × average package risk
  )
```

The second term prevents a risky leaf from disappearing when path decay makes the root value look
artificially calm.

## Critical paths

Every non-root package is paired with its shortest path from the root. Paths are ranked by own risk
and criticality, with a deterministic package-ID tie breaker. The interface shows the first four;
the JSON analysis retains the first eight.

Path reasons come from the largest weighted score contribution. They describe technical project
evidence and never name or rate an individual.

## Export architecture

### CycloneDX

The exporter produces CycloneDX 1.6 JSON:

- an application root component;
- one library component per dependency;
- graph dependencies using stable `bom-ref` IDs;
- package URLs for npm or PyPI-shaped inputs when a version is known;
- weather, risk, criticality, confidence, and missing-data properties; and
- sanitized repository references.

The serial number is a deterministic UUID derived from graph identity. The metadata timestamp still
records the explicit analysis clock.

### Upgrade plan

Upgrade actions are classified as major, minor, patch, review, or collect-metadata. Priority combines
exposure, criticality, and low confidence. Estimated reduction is a planning estimate, not a promise
that an upgrade removes a vulnerability or operational risk.

### HTML report

The CLI report escapes all input-derived text. It contains a summary, package table, critical paths,
and top upgrade actions. It does not load external scripts, fonts, or images.

## Interface state

The React application owns one `WorkspaceData` value:

- validated snapshot;
- metadata map;
- human-readable source label; and
- optional bundled-scenario ID.

Changing a scenario or file creates a new workspace, which triggers one memoized core analysis.
Uploading a new lockfile resets metadata so observations from a previous project cannot leak into
the new result. Uploading fixture metadata explicitly joins it to the current snapshot.

The D3 force layout starts from package-ID-derived coordinates, runs a fixed 220 ticks, and stops
before render. Screenshots and tests therefore receive stable node positions.

## CLI boundaries

The CLI is the only interface that can opt into network metadata. Its order is:

1. read and parse the lockfile;
2. read optional fixture metadata;
3. optionally fetch npm metadata;
4. optionally enrich supported repository URLs through GitHub;
5. analyze with the requested clock;
6. create all artifacts in memory; and
7. write four files to the selected output directory.

No output directory is created when input parsing fails.

GitHub credentials are read from a caller-selected environment variable. They exist only in an
Authorization header and are not copied into metadata, warnings, logs, or output files.

## Error model

- parsing failures use `LockfileParseError` with a stable code;
- file failures use `FileAdapterError` and expose only the basename;
- fixture validation failures use `FixtureFormatError`;
- network adapters return package-scoped structured warnings so partial metadata remains usable;
- CLI argument and input failures set a nonzero exit code; and
- Web failures remain visible in an accessible alert while the last valid analysis stays intact.

Errors are not converted into a successful empty result.

## Determinism

Determinism depends on three explicit inputs:

1. lockfile content;
2. metadata content; and
3. analysis clock.

Package IDs, edge order, traversal order, critical-path ties, SBOM serial number, and graph layout
are deterministic. Online observations can change; audit workflows should save a fixture and use
`--clock`.

## Complexity and scale

Graph construction is linear in nodes and edges. Current criticality, path ranking, and bounded
propagation have quadratic worst-case behavior for large graphs. The committed benchmark measures
100, 500, and 1,000 package chains; the 1,000-package core run is below two seconds on the recorded
machine.

The Web map renders every node and edge and runs a fixed D3 simulation. v0.1.0 targets lockfiles
small enough for human review. Filtering, graph clustering, and virtualization are future work for
larger graphs.

## Schema and compatibility

Core snapshots, analyses, fixtures, and plans carry `schemaVersion: "1.0"`. Additive fields may
appear in minor versions. Removing fields, changing meanings, or accepting a previously rejected
unsafe input class requires an explicit compatibility review and normally a major release.
