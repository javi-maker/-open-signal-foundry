# AGENTS.md

## Cursor Cloud specific instructions

Open Signal Foundry is a single-product repo: a Next.js 16 + React 19 landing site
run through **Vinext** on the **Cloudflare Workers** runtime (local dev via Vite +
`@cloudflare/vite-plugin`/Miniflare). There is no separate backend, database, or
container to run — the site renders from in-file content today. Node `>=22.13.0`
and npm are required.

### Services

Only one service exists. Commands are defined in `package.json` scripts:

- Dev server: `npm run dev` — starts Vite on `0.0.0.0:5173`, embedding the
  Cloudflare Workers runtime. Loading `http://localhost:5173/` serves the SSR site.
- Lint: `npm run lint` · Typecheck: `npm run typecheck`
- Build + rendered-HTML test: `npm test` (runs `npm run build` then
  `node --test tests/rendered-html.test.mjs`). Build alone: `npm run build`.
- Full public-release gate: `npm run preflight:public` (secret/large-file scan,
  then lint + typecheck + test).

### Non-obvious caveats

- npm scripts wrap commands in `scripts/sites-env.sh`, which pins `HOME`, `TMPDIR`,
  and the npm cache under `.sites-runtime/` (see `.npmrc` `cache=.sites-runtime/npm-cache`).
  Run the npm scripts rather than calling `eslint`/`tsc`/`vite`/`drizzle-kit`
  directly, or those tools won't find the expected environment.
- `npm run build` and `npm test` are time-bounded via GNU `timeout` in
  `scripts/build-verified.sh` (3m build). The helper scripts need Linux `flock`,
  `curl`, GNU `timeout`, and `sha256sum`.
- There is intentionally **no `wrangler.jsonc`**. Cloudflare bindings come from
  `vite.config.ts` + `.openai/hosting.json`. D1/R2/Images bindings are scaffolded
  but disabled (`d1: null`, `r2: null`), and `db/schema.ts` is empty — no external
  database is needed to run the app. `examples/d1/` is opt-in and not part of the
  running site.
- Dependencies: `npm ci` (plain) works and is what the update script uses.
  `npm run install:ci` is a stricter CI-only variant with bounded network +
  integrity preflight for the `vinext` tarball; prefer plain `npm ci` locally.
