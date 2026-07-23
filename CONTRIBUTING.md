# Contributing

Thank you for helping make dependency risk easier to understand.

## Development workflow

1. Create a focused branch from `main`.
2. Install the locked toolchain with `npm ci`.
3. Add tests that exercise real inputs and failure behavior.
4. Run `npm run lint`, `npm run typecheck`, `npm run test:coverage`, and `npm run build`.
5. Open a pull request that explains the user impact and verification performed.

Domain rules belong in `src/core`; external formats and services belong in `src/adapters`. Fixture
data must be synthetic, deterministic, and free of credentials or personal information.

## Commit and review expectations

Use concise imperative commits. Do not add unrelated author trailers. Reviews prioritize
explainability, privacy boundaries, deterministic tests, and backward-compatible exported schemas.
