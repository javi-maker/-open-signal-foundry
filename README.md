# Open Signal Foundry

Open Signal Foundry is a public working surface for research systems, applied
AI, and decision infrastructure. This repository begins with the production
site and a controlled intake path for the larger body of work that will follow.

## Current baseline

- Responsive public site built with Next.js, React, Vinext, and Cloudflare
- Deterministic dependency lock and production build validation
- Public-push preflight for secrets, unsafe filenames, and oversized files
- CI checks for lint, build, artifact integrity, and rendered output
- A staged import runbook for moving a large archive without losing provenance

## Project map

```text
app/                    Site routes and visual system
public/                 Static public assets
scripts/                Build, validation, and public-push controls
tests/                  Rendered artifact checks
docs/IMPORT_RUNBOOK.md  Controlled mass-import sequence
.openai/hosting.json    OpenAI Sites deployment identity
```

## Local development

Prerequisites:

- Node.js `>=22.13.0`
- Linux with `flock`, `curl`, and GNU `timeout` for the Sites helper scripts

```bash
npm ci
npm run dev
```

The local server uses the existing Vinext/Vite configuration. The project does
not use `wrangler.jsonc`.

## Validation

Run the complete public-release gate before a large import or push:

```bash
npm run preflight:public
```

The gate checks candidate files without printing suspected secret values, then
runs lint and the production artifact tests. See
[the import runbook](docs/IMPORT_RUNBOOK.md) for the recommended batch order.

## Repository topology

The Sites-managed source remote and the public GitHub remote are intentionally
separate. Keep the Sites remote as `origin`; add the public repository as a
second remote named `github` when it exists:

```bash
git remote add github https://github.com/javi-maker/-open-signal-foundry.git
git push github main
```

This preserves Sites deployment continuity while allowing the exact reviewed
commit to be mirrored publicly. Keep future pushes explicit by remote so a
Sites checkpoint and a GitHub release cannot be sent to the wrong destination.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before proposing changes. Do not place
credentials, private source material, personal data, or controlled information
in issues, commits, pull requests, or examples. Security reports should follow
[SECURITY.md](SECURITY.md).

## License

Licensed under the [Apache License 2.0](LICENSE).
