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

## Run every scenario

```bash
npm run cli -- analyze examples/healthy/package-lock.json \
  --metadata examples/healthy/metadata.json \
  --clock 2026-07-23T00:00:00.000Z \
  --output demo-output/healthy

npm run cli -- analyze examples/single-point/package-lock.json \
  --metadata examples/single-point/metadata.json \
  --clock 2026-07-23T00:00:00.000Z \
  --output demo-output/single-point

npm run cli -- analyze examples/version-storm/pnpm-lock.yaml \
  --metadata examples/version-storm/metadata.json \
  --clock 2026-07-23T00:00:00.000Z \
  --output demo-output/version-storm
```

Expected summaries:

| Scenario      | Packages | Risk | Weather | Confidence |
| ------------- | -------: | ---: | ------- | ---------: |
| Healthy       |        7 | 14.3 | Clear   |        95% |
| Single point  |        5 | 40.6 | Breezy  |        95% |
| Version storm |        7 | 54.8 | Rain    |        95% |

Each output directory contains:

- `analysis.json`;
- `sbom.cdx.json`;
- `upgrade-plan.json`; and
- `report.html`.

The browser UI bundles the same files and produces the same results. Run `npm run demo:capture` to
recreate the screenshots from Version storm.

## Requirements example

```bash
npm run cli -- analyze examples/requirements.txt \
  --clock 2026-07-23T00:00:00.000Z \
  --output demo-output/requirements
```

No metadata is supplied, so confidence is intentionally low. This demonstrates that missing
observations become uncertainty instead of fabricated health.

## Fixture schema

Metadata is keyed by normalized package ID and includes a fixed observation time:

```json
{
  "schemaVersion": "1.0",
  "license": "MIT",
  "observedAt": "2026-07-20T00:00:00.000Z",
  "packages": {
    "pkg:example@1.0.0": {
      "latestVersion": "1.1.0",
      "lastReleaseAt": "2026-07-10T00:00:00.000Z",
      "lastActivityAt": "2026-07-18T00:00:00.000Z",
      "releasesLast90Days": 2,
      "releasesLast365Days": 8,
      "maintainerCount": 3,
      "repositoryUrl": null,
      "archived": false
    }
  }
}
```

All values in the committed scenarios are synthetic.
