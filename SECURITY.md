# Security policy

## Supported versions

Security fixes are applied to the latest release on the `main` branch.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting for this repository. Do not open a public issue for a
suspected credential leak or exploitable flaw. Include a minimal reproduction, affected input
format, impact, and suggested mitigation when available.

Dependency Weather Map reads local files only when the user selects or passes them. Online metadata
adapters are opt-in, and credentials must be supplied through transient environment variables.
