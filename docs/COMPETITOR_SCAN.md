# Public repository sample scan

Scan date: 2026-07-23

Method: authenticated GitHub CLI repository search and repository metadata inspection

Scope: public repositories matching the exact name, exact slug, dependency graph visualization,
dependency health, npm graph, SBOM visualization, and supply-chain visualization terms

GitHub search returned no repository for the exact project name `Dependency Weather Map`, no
repository named `dependency-weather-map`, and no existing repository at
`KanadeK/dependency-weather-map`. Counts and update timestamps below are a point-in-time sample and
will naturally change.

| Repository                                                                                              | Stars | Last update (UTC) | Main function                                                       | Overlap with this project                                                                     |
| ------------------------------------------------------------------------------------------------------- | ----: | ----------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [kisielk/godepgraph](https://github.com/kisielk/godepgraph)                                             | 1,259 | 2026-07-21        | Render Go package dependency graphs                                 | Graph structure and visualization; no cross-format health weather or upgrade plan             |
| [clue/graph-composer](https://github.com/clue/graph-composer)                                           |   935 | 2026-07-17        | Visualize Composer dependency graphs                                | Lockfile-adjacent graph rendering for one ecosystem                                           |
| [anvaka/npmrank](https://github.com/anvaka/npmrank)                                                     |   294 | 2026-06-13        | Compute metrics over the npm dependency graph                       | Graph criticality metrics; oriented toward registry-wide ranking                              |
| [CycloneDX/Sunshine](https://github.com/CycloneDX/Sunshine)                                             |   119 | 2026-07-09        | Visualize CycloneDX SBOM documents                                  | SBOM visualization; starts from an existing SBOM rather than a lockfile risk model            |
| [TypeFox/npm-dependency-graph](https://github.com/TypeFox/npm-dependency-graph)                         |    59 | 2025-10-06        | Interactive npm dependency graph with Sprotty                       | Browser graph for npm; no explainable weather dimensions or risk propagation                  |
| [kxxt/cargo-visualize](https://github.com/kxxt/cargo-visualize)                                         |    42 | 2026-07-08        | Interactive Cargo dependency graph                                  | Interactive graph and SBOM adjacency for Rust only                                            |
| [seebom-labs/BOMHort](https://github.com/seebom-labs/BOMHort)                                           |    27 | 2026-07-23        | Kubernetes-native SBOM governance platform                          | SBOM governance and supply-chain visibility at platform scale                                 |
| [faythashiedu/AI_Supply_Chain_Observatory](https://github.com/faythashiedu/AI_Supply_Chain_Observatory) |     9 | 2026-07-14        | Visualize AI/ML dependencies with security data                     | Interactive supply-chain graph in a specialized AI/ML domain                                  |
| [martindotts/dephealth](https://github.com/martindotts/dephealth)                                       |     5 | 2026-03-20        | Analyze Node.js dependency health                                   | Health analysis for Node.js; adjacent scoring focus without this project's path weather model |
| [ossiq/ossiq](https://github.com/ossiq/ossiq)                                                           |     3 | 2026-07-21        | Track version lag and dependency health at scale                    | Version lag and maintenance planning; broader service orientation                             |
| [dmjsdev/packlock](https://github.com/dmjsdev/packlock)                                                 |     1 | 2026-03-08        | Show npm dependency size and vulnerabilities                        | Parses npm graphs and visualizes package-level risk signals                                   |
| [liuisaac/npm-blast-radius](https://github.com/liuisaac/npm-blast-radius)                               |     0 | 2026-05-21        | Compute npm criticality, blast radius, and maintainer concentration | Critical-path and concentration metrics at registry scale                                     |

## Naming decision

The default name and slug remain appropriate. The sampled results did not reveal an active project
with the same name and a highly isomorphic feature set, so the fallback name `PackageClimate` is not
needed.

## Differentiation decision

No sampled repository overlaps more than roughly 70% of the MVP. The closest projects each cover
one slice: graph rendering, package health, registry-scale criticality, or SBOM governance.
Dependency Weather Map keeps a narrower local-first workflow and joins those slices into one
auditable path:

1. parse committed lockfiles without requiring a hosted service;
2. combine deterministic or explicitly requested metadata;
3. expose formula inputs, missing data, and uncertainty;
4. propagate package changes into upstream dependency paths;
5. present ecosystem weather without attaching negative labels to people; and
6. export both an SBOM-style document and a prioritized upgrade plan.

The project intentionally does not compete as a vulnerability database, maintainer reputation
system, or registry-wide surveillance platform.
