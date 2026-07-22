# DoS Mitigation

Defensive controls that keep the public site available under floods, scanner
traffic, and other abusive request patterns. This document covers what the
application enforces itself and which protections live in the platform layer
outside this repository.

## What the Worker enforces (this repository)

All request filtering lives in `worker/abuse-guard.ts` and runs at the top of
the Worker entry (`worker/index.ts`), before any SSR or image-transform work:

- **Method allowlist.** Only `GET`, `HEAD`, and `OPTIONS` are served; other
  methods receive `405` with an `Allow` header. The site has no mutation
  endpoints, so request bodies never reach application code.
- **Probe-path rejection.** Common vulnerability-scanner paths (WordPress,
  PHP, dotfiles such as `.env` and `.git`, backup extensions) return an
  immediate `404` without invoking the renderer. `/.well-known/` remains
  reachable.
- **Threat signals.** When Cloudflare provides `request.cf` scores, clients
  with a high threat score are refused with `403`, and likely-automated
  clients (low bot score, not a verified crawler) get a much smaller request
  budget. Absent signals mean normal treatment, so nothing breaks in local
  development.
- **Tiered rate limits.** Per-client budgets over a 10-second burst window and
  a 60-second sustained window, keyed by `CF-Connecting-IP` (or a coarse
  fingerprint hash when absent; `X-Forwarded-For` alone is never trusted):
  - `document` (SSR HTML): moderate limits, protects render CPU
  - `image` (`/_vinext/image`): strictest limits, protects transform CPU
  - `asset` (static files): generous limits, caps outright floods
  Limits live in `TIER_LIMITS` in `worker/abuse-guard.ts`; tune them there.
- **Limiter design.** Burst counting is per-isolate memory (precise, zero
  I/O). Sustained counting is mirrored into the Cache API so isolates in the
  same colo converge on one budget without requiring KV or Durable Object
  bindings. The limiter fails open: a Cache API error never blocks a request,
  which avoids self-inflicted outages from the protection layer itself.
- **Denial responses.** `429` responses carry `Retry-After` and all denials
  carry `Cache-Control: no-store` plus `X-Content-Type-Options: nosniff` with
  minimal bodies, keeping rejected floods cheap.

Security and cache headers for served responses are configured in
`next.config.ts` (`headers()`): CSP, `X-Frame-Options`, `Referrer-Policy`,
`X-Content-Type-Options`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`,
and a public `Cache-Control` policy for the homepage so shared caches can
absorb repeat SSR.

## What the platform layer provides (outside this repository)

Volumetric network floods (L3/L4 and large L7 events) are absorbed by
Cloudflare's edge before they reach the Worker; application code cannot and
does not need to replace that. If the hosting control plane (OpenAI Sites or
the Cloudflare dashboard for the zone) exposes them, the following are worth
enabling and are complementary to the in-repo guard:

- **Managed DDoS protection** — enabled by default on Cloudflare zones.
- **Under Attack Mode** — temporary interstitial challenges during an active
  incident.
- **Bot Fight Mode / Super Bot Fight Mode** — challenges known-automated
  traffic before it reaches the Worker.
- **WAF rate-limiting rules** — zone-level per-IP limits that act earlier
  than Worker code and off-load enforcement entirely.

The in-repo guard is intentionally conservative so that it remains correct
even when none of these dashboard controls are available.

## Verifying the controls

```bash
npm test              # includes tests/abuse-guard.test.mjs
npm run preflight:public
```

Manual spot checks against a running server (`npm run dev` or `vinext start`):

- `curl -si https://<host>/ | head` — expect `200` plus the security headers
- `curl -si -X POST https://<host>/` — expect `405` with `Allow: GET, HEAD, OPTIONS`
- `curl -si https://<host>/wp-login.php` — expect `404`
- Rapid repeats of `curl -s -o /dev/null -w "%{http_code}\n" https://<host>/`
  — expect `429` with `Retry-After` once the burst budget is exceeded

## Scope notes

- Request bodies, D1, and R2 are out of scope while those surfaces stay
  disabled; revisit budgets before enabling any write endpoint.
- The example notes API under `examples/d1/` is not deployed and must not be
  shipped without authentication and per-client write limits.
