# Benchmark

## Purpose

These measurements provide a reproducible v0.1.0 baseline for core analysis and the production Web
bundle. They are not a universal performance claim. Hardware, Node, browser, graph shape, and
background load can change the result.

## Recorded environment

Recorded on 2026-07-23 with:

| Property       | Value                    |
| -------------- | ------------------------ |
| Operating mode | Windows x64              |
| Processor      | Intel Core i9-14900HX    |
| Logical cores  | 32                       |
| Memory         | 31.8 GiB                 |
| Node           | v24.18.0                 |
| Tool version   | 0.1.0                    |
| Analysis clock | 2026-07-23T00:00:00.000Z |

## Core benchmark

Command:

```bash
npm run benchmark
```

The generator creates a deterministic dependency chain with up to 12 direct roots. Metadata is
empty, so the same uncertainty path runs at every size.

| Packages | Edges | Duration | Heap delta | Overall risk | Critical paths |
| -------: | ----: | -------: | ---------: | -----------: | -------------: |
|      100 |   111 |  58.6 ms |    2.6 MiB |         53.3 |              8 |
|      500 |   511 | 478.8 ms |    7.2 MiB |         53.1 |              8 |
|    1,000 | 1,011 |   1.68 s |   19.8 MiB |         53.1 |              8 |

An independent Vitest performance regression analyzes 1,000 packages with a 10-second upper bound.
The wider bound is intentional so shared CI runners do not fail on normal scheduling noise. The
recorded local test duration was 2.76 seconds under V8 coverage instrumentation and about 1.77
seconds without coverage.

## Production Web benchmark

Build and measure:

```bash
npm run build
npm run benchmark:web
```

The script starts Vite production preview, opens Chromium at 1440x1000, waits for network idle,
changes the bundled scenario from Healthy harbor to Version storm, verifies the 54.8 result, and
collects page errors.

| Metric                              |   Result |
| ----------------------------------- | -------: |
| Node wall-clock navigation          | 556.5 ms |
| Browser Navigation Timing duration  |  90.2 ms |
| Scenario analysis and UI transition | 299.9 ms |
| Loaded resources                    |        2 |
| Browser console or page errors      |        0 |

The production JavaScript bundle measured 592.87 kB minified and 173.37 kB gzip. The CSS bundle
measured 16.47 kB minified and 4.27 kB gzip. Vite reports that the JavaScript chunk exceeds its
default 500 kB advisory threshold. This is a known v0.1.0 optimization target, not a hidden warning.

## Interpretation

- Core analysis is reasonable for the review-sized graphs targeted by v0.1.0.
- Current criticality, path ranking, and bounded propagation have quadratic worst-case behavior.
- The browser D3 map renders every node and edge and runs 220 deterministic simulation ticks.
- The 1,000-package test covers the domain core, not a claim that visual review of 1,000 nodes is
  ergonomic.
- Bundle splitting and graph filtering are appropriate next steps before targeting much larger
  browser datasets.

## Reproducing results

1. use the locked dependencies with `npm ci`;
2. record the Node version and hardware;
3. avoid running both benchmarks in parallel;
4. run `npm run benchmark`;
5. run `npm run build`;
6. run `npm run benchmark:web`; and
7. keep the raw JSON console output with the test evidence.

The benchmark scripts use no external API and no random input.
