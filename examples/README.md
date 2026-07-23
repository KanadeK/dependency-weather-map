# Reproducible example ecosystems

All package names, versions, repository observations, and dependency relationships in this
directory are synthetic. They are distributed under the repository's MIT license and may be used
offline in tests, demos, screenshots, and documentation.

| Scenario        | Input            | What it demonstrates                                                      |
| --------------- | ---------------- | ------------------------------------------------------------------------- |
| `healthy`       | npm package lock | Current versions, recent activity, several maintainers, and low path risk |
| `single-point`  | npm package lock | Shared upstream paths affected by concentrated maintenance capacity       |
| `version-storm` | pnpm lock        | Major-version drift and a short-term release burst on central packages    |

`requirements.txt` is an additional format sample used to demonstrate uncertainty when a
requirements file does not pin every version and no metadata fixture is supplied.

Every scenario pairs a real lockfile-shaped input with `metadata.json`. Metadata snapshots have a
fixed `observedAt` value so repeated analyses with the documented clock produce identical output.
