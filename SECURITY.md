# Security policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |
| Earlier | No        |

Security fixes are applied to the latest release and the `main` branch.

## Reporting a vulnerability

Use GitHub private vulnerability reporting:

`https://github.com/KanadeK/dependency-weather-map/security/advisories/new`

Do not open a public issue for a suspected credential leak or exploitable flaw.

Include:

- affected version or commit;
- affected input format or interface;
- a minimal reproduction using synthetic data;
- confidentiality, integrity, or availability impact;
- whether a token or private package name may have been exposed; and
- a suggested mitigation when available.

Do not include a real credential, private lockfile, or personal data in the report. Replace values
with a minimal synthetic reproduction.

## Project security boundary

Dependency Weather Map analyzes dependency metadata. It is not a vulnerability scanner and does not
declare a package safe.

- Browser analysis is local and has no online metadata adapter.
- CLI network metadata is an explicit opt-in.
- GitHub tokens are read from named environment variables and are not serialized.
- Requirements inputs that could trigger extra I/O are rejected.
- Output artifacts may contain private package names and need appropriate protection.

Read [Privacy and security](docs/PRIVACY_AND_SECURITY.md) for the complete threat model and tested
controls.
