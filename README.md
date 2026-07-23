# Dependency Weather Map

Dependency Weather Map turns lockfile structure and package metadata into an explainable view of
dependency activity, version drift, release pressure, breaking-change exposure, and critical
paths.

The project is local-first: deterministic fixture data powers development and testing, while
network metadata remains an explicit opt-in. It does not score or shame individual maintainers.

## Project status

Version `0.1.0` is under active implementation. The repository is organized around a framework-free
domain core, adapters, a browser interface, and a Node CLI.

## Development

Requirements: Node.js 22.12 or newer.

```bash
npm ci
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

The complete usage guide and reproducible demos are added as the implementation milestones land.

## License

[MIT](LICENSE)
