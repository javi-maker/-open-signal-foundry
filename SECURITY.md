# Security Policy

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability, exposed credential,
or sensitive-data disclosure. Use GitHub's private vulnerability reporting for
this repository once enabled. If that channel is unavailable, contact the
repository owner through a previously verified private channel.

Include only the minimum evidence necessary to reproduce the issue. Never add
live credentials, personal data, private source documents, or exploit payloads
to a public ticket or pull request.

## Supported surface

Security fixes target the current default branch and current production Site.
Historical snapshots may be retained for provenance but are not independently
supported deployments.

Operational denial-of-service mitigation (edge abuse guard, rate limits, and
platform-layer controls) is documented in
[docs/DOS_MITIGATION.md](docs/DOS_MITIGATION.md).
