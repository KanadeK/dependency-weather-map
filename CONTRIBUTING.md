# Contributing

Thank you for helping make dependency change easier to understand.

## Principles

Contributions must preserve these boundaries:

- explainable project-level evidence, never negative labels for individuals;
- local browser analysis with no implicit network request;
- explicit clocks and deterministic fixtures in tests;
- strict validation at external boundaries;
- no secrets, scraped personal data, or copyrighted fixture content; and
- failures remain visible instead of becoming successful empty results.

## Requirements

- Node.js 22.12 or newer
- npm with lockfile support
- Chromium installed through Playwright for E2E tests

Install exactly the locked dependencies:

```bash
npm ci
npx playwright install chromium
```

## Repository structure

- `src/core`: domain schemas, parsing, graph analysis, scoring, and exports
- `src/adapters`: disk, browser, fixture, npm, GitHub, and URL boundaries
- `src/ui` and `src/App.tsx`: presentation and browser workspace state
- `src/cli`: command parsing, artifact writing, and static HTML report
- `examples`: synthetic deterministic inputs
- `tests/unit`: pure functions and adapter contracts
- `tests/integration`: real process, file, HTTP, and performance boundaries
- `tests/e2e`: complete user workflows

Do not put file I/O, fetch calls, React state, or environment-variable access in `src/core`.

## Development workflow

1. Create a focused branch from `main`.
2. Reproduce the current behavior with a minimal test.
3. Implement the smallest coherent change.
4. Add real success, boundary, and failure assertions.
5. Update both README languages and linked docs when behavior changes.
6. Run the full quality set.
7. Open a pull request that explains user impact, privacy impact, and verification.

```bash
npm run format
npm run lint
npm run typecheck
npm run test:coverage
npm run test:e2e
npm run build
```

If the visual interface changes, regenerate and inspect the screenshots:

```bash
npm run demo:capture
```

If graph algorithms or bundle behavior change, rerun:

```bash
npm run benchmark
npm run build
npm run benchmark:web
```

## Tests

Tests must verify real behavior. Do not use assertions that only prove a constant is true.

- Parser changes need valid, boundary, and invalid inputs.
- Scoring changes need exact factors, weather boundaries, missing metadata, and an injected clock.
- Adapter changes need success, HTTP or file failure, and sensitive-value retention checks.
- CLI changes need a spawned process and a temporary output directory.
- UI changes need a user-visible state transition and keyboard behavior.
- Every bug found during development needs a regression assertion.

External APIs are not allowed in the test suite. Use the loopback fixture server or committed
fixtures.

Coverage thresholds are enforced in `vitest.config.ts`. Do not lower a threshold or weaken an
assertion to make a change pass.

## Fixtures

Fixture package names and dependency relationships must be synthetic. Metadata files require:

- `schemaVersion: "1.0"`;
- `license: "MIT"`;
- a fixed ISO `observedAt`; and
- no real person, credential, private URL, or unlicensed content.

Document a new scenario in `examples/README.md`.

## Scoring changes

A scoring change must include:

1. the user problem it addresses;
2. the exact formula or threshold change;
3. examples that improve and worsen;
4. uncertainty behavior;
5. a regression test;
6. benchmark impact; and
7. an update to the architecture and README formula description.

Opaque machine-learning scores are outside the project scope.

## Security

Do not place a token in a CLI argument, fixture, screenshot, log, or test snapshot. Online adapters
may read a token only from an explicitly named environment variable.

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Commits and review

Use concise imperative commit messages. Do not add unrelated author trailers or a
`Co-authored-by` line. Keep generated output and caches out of commits.

Reviews prioritize correctness, explainability, privacy boundaries, deterministic behavior,
accessibility, and backwards-compatible schemas.
