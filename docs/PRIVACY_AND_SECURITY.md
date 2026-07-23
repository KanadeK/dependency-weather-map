# Privacy and security

## Summary

Dependency Weather Map is local first. The browser application reads selected files into memory,
does not upload them, and does not call package registries. Network metadata exists only in the Node
CLI and requires explicit options.

This document describes the v0.1.0 boundary. It is not a guarantee that a dependency is secure.

## Data-flow matrix

| Mode                       | Reads                               | External network            | Writes                               |
| -------------------------- | ----------------------------------- | --------------------------- | ------------------------------------ |
| Bundled browser scenario   | MIT-licensed synthetic fixtures     | None                        | User-triggered browser downloads     |
| Browser file analysis      | User-selected lockfile and fixture  | None                        | User-triggered browser downloads     |
| CLI offline                | Explicit local paths                | None                        | Explicit output directory            |
| CLI with `--online`        | Lockfile plus npm public metadata   | `registry.npmjs.org`        | Explicit output directory            |
| CLI with GitHub enrichment | Metadata repository URLs and token  | `api.github.com`            | Explicit output directory            |
| GitHub Pages               | Repository-owned Web bundle         | None from application logic | None                                 |
| Tests                      | Fixtures, temp files, local servers | Loopback only               | Ignored reports and temp directories |

The Web application contains no npm or GitHub adapter import, which prevents those Node and network
paths from entering the browser bundle.

## Sensitive input

Lockfiles can contain:

- private package and organization names;
- internal version history;
- repository URLs;
- a dependency inventory useful to an attacker; and
- local path fragments in unsupported or malformed entries.

Treat a generated analysis, SBOM, upgrade plan, or HTML report with the same confidentiality as the
source lockfile.

The browser is the safest mode for a sensitive graph because analysis stays in the current tab.
Closing or refreshing the tab discards the in-memory workspace. Downloads remain on the device and
must be managed by the user.

## Browser controls

- Files are read only after a user selects them.
- The app uses the browser File API and creates no background upload.
- Bundled scenarios are compiled from synthetic repository files.
- Theme preference is the only value stored in `localStorage`.
- Analysis data is not placed in cookies, IndexedDB, localStorage, analytics, or telemetry.
- The UI opens GitHub only when the user follows the visible repository link.
- E2E tests observe all requests during analysis and assert that no external hostname is contacted.

GitHub Pages deploys the static application and synthetic examples only. It cannot access a local
file until the user selects one, and it has no server-side upload endpoint.

## CLI online boundary

`--online` opts into npm Registry requests for npm and pnpm inputs. Package names are necessarily
included in those request URLs. Do not use this option for private names unless the disclosure is
acceptable.

Python requirements do not have a live PyPI adapter in v0.1.0. Supplying `--online` for that source
produces an explicit unsupported warning.

GitHub enrichment runs only when `--github-token-env <name>` is present. It operates on supported
GitHub repository URLs already present in the metadata map.

## Credential handling

The GitHub token:

- is read from the named environment variable;
- is added only as a Bearer Authorization request header;
- is never accepted as a command argument;
- is not stored in the metadata map;
- is not included in warnings or error messages;
- is not serialized to JSON, HTML, SBOM, or upgrade-plan output; and
- is covered by a local HTTP integration test that observes the request header and verifies the
  returned result does not retain the token.

Use a short-lived token with the narrowest scope necessary. Public repository metadata does not
normally require repository write permission. Clear the environment variable after use.

Never commit a token to a fixture or `.env` file. `.env` and `.env.*` are ignored, with only an
explicit `.env.example` eligible for tracking.

## URL sanitization

Before repository URLs reach an export:

1. `git+` is removed;
2. supported SSH and `git://` forms are converted to HTTPS;
3. only HTTP and HTTPS remain allowed;
4. username and password fields are removed;
5. query strings and fragments are removed;
6. `.git` and trailing slashes are normalized; and
7. GitHub owner and repository segments are validated before API use.

CycloneDX privacy tests start with a URL containing user info and a private query value, then assert
that neither value appears in serialized output.

## File and error handling

The disk adapter maps missing, permission-denied, and generic read failures to stable error codes.
Messages contain the basename only, not the parent directory. A malformed file remains a parse
error, which is distinct from a missing file.

The requirements parser rejects includes, URL dependencies, VCS references, editable installs, and
local paths. It never follows a secondary file or executes package code.

The CLI creates its output directory only after input and optional enrichment complete. A missing
input exits nonzero and does not leave a partial report.

The HTML report escapes package names, versions, paths, and explanations. It does not include active
JavaScript or external resources.

## Metadata integrity

Online responses are parsed through Zod schemas. Invalid JSON or an unexpected shape produces a
warning and no metadata for that package. HTTP and network failures remain visible.

Missing evidence increases uncertainty. This prevents unavailable metadata from becoming a false
low-risk result.

Fixture metadata carries an observation timestamp and a required MIT license declaration. Tests use
a fixed clock and never silently substitute the current time.

## Threat model

### In scope

- accidental upload or external request from browser analysis;
- token retention in returned metadata or artifacts;
- user info and secrets embedded in repository URLs;
- absolute local paths in file errors;
- active content injection into the HTML report;
- unsafe requirements directives that could trigger more I/O;
- malformed external metadata;
- partial artifacts after input failure; and
- deployment of user data to Pages.

### Out of scope for v0.1.0

- malicious browser extensions or a compromised browser profile;
- a compromised Node runtime, operating system, npm registry, or GitHub service;
- local users who can already read the selected files or output directory;
- vulnerability detection and exploitability analysis;
- package-install lifecycle scripts, because this tool does not install analyzed packages;
- signature verification for upstream registry data; and
- sandboxing an intentionally modified fork.

## Tested controls

The repository includes tests for:

- browser analysis with no external hostname request;
- transient GitHub token use without token retention;
- URL credential and query removal from SBOM output;
- missing files without absolute-directory disclosure;
- simulated operating-system permission denial;
- malformed lockfile and fixture input;
- invalid and failing HTTP fixture responses;
- CLI nonzero exit and absence of partial output;
- real browser downloads based on the current analysis; and
- Pages-compatible bundled scenarios containing synthetic data only.

Run them with:

```bash
npm run test:coverage
npm run test:e2e
```

## Output review checklist

Before sharing a report:

1. inspect package names for private identifiers;
2. inspect repository URLs;
3. confirm the output directory has appropriate permissions;
4. avoid pasting the full report into a public issue;
5. remove the output when it is no longer needed; and
6. use deterministic fixtures rather than live data when publishing a reproducible example.

## Vulnerability reporting

Use GitHub private vulnerability reporting for the repository. Do not open a public issue for a
suspected credential leak or exploitable flaw. Include the affected version, input class, minimal
reproduction, impact, and any suggested mitigation.

See [SECURITY.md](../SECURITY.md) for the supported-version policy.
