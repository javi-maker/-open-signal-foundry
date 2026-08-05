/**
 * Edge abuse guard for the Cloudflare Worker entry point.
 *
 * Defensive DoS/abuse mitigation only: cheap request filtering (method and
 * probe-path rejection) plus best-effort, tiered per-client rate limiting.
 * Counters are kept in isolate memory (precise burst control) and mirrored
 * into the Cache API (shared per-colo sustained control) so no extra Workers
 * bindings are required. The limiter fails open: if the shared cache is
 * unavailable, local counting still applies and requests are never dropped
 * because of limiter errors.
 */

export interface WaitUntilContext {
  waitUntil(promise: Promise<unknown>): void;
}

export type RequestTier = "document" | "image" | "asset";

export interface WindowConfig {
  windowSeconds: number;
  limit: number;
  /** Stricter allowance applied when Cloudflare signals likely automation. */
  elevatedLimit: number;
}

export interface TierConfig {
  burst: WindowConfig;
  sustained: WindowConfig;
}

/**
 * Per-client request budgets. "document" covers SSR HTML (CPU-bound),
 * "image" covers /_vinext/image transforms (the most expensive path), and
 * "asset" covers static files (cheap, so limits only cap outright floods).
 */
export const TIER_LIMITS: Record<RequestTier, TierConfig> = {
  document: {
    burst: { windowSeconds: 10, limit: 15, elevatedLimit: 4 },
    sustained: { windowSeconds: 60, limit: 90, elevatedLimit: 12 },
  },
  image: {
    burst: { windowSeconds: 10, limit: 10, elevatedLimit: 2 },
    sustained: { windowSeconds: 60, limit: 40, elevatedLimit: 6 },
  },
  asset: {
    burst: { windowSeconds: 10, limit: 60, elevatedLimit: 15 },
    sustained: { windowSeconds: 60, limit: 300, elevatedLimit: 40 },
  },
};

export const ALLOWED_METHODS: ReadonlySet<string> = new Set([
  "GET",
  "HEAD",
  "OPTIONS",
]);

/**
 * Scanner/probe paths this site never serves. Rejected before SSR so floods
 * of vulnerability scans cannot consume render CPU. `/.well-known/` is not
 * matched by any pattern and stays reachable.
 */
const PROBE_PATH_PATTERNS: readonly RegExp[] = [
  /^\/wp-(admin|login|content|includes|json)([/.]|$)/i,
  /^\/xmlrpc\.php$/i,
  /\.(php|phps|asp|aspx|jsp|jspx|cgi)$/i,
  /^\/(phpmyadmin|pma|mysql|adminer)([/.]|$)/i,
  /^\/cgi-bin([/.]|$)/i,
  /^\/vendor\/phpunit([/.]|$)/i,
  /(^|\/)\.(git|svn|hg|env|aws|ssh|npmrc|htpasswd|htaccess)([/.]|$)/i,
  /(^|\/)(id_rsa|id_dsa|id_ecdsa|id_ed25519)$/i,
  /\.(sql|bak|old|orig|swp)$/i,
];

export type ThreatLevel = "normal" | "elevated" | "block";

interface CfSignals {
  threatScore?: number;
  botManagement?: {
    score?: number;
    verifiedBot?: boolean;
  };
}

interface SharedCache {
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<unknown>;
}

export interface GuardOptions {
  /** Injectable clock for tests. */
  nowMs?: number;
  /** Injectable shared counter store; `null` disables the shared store. */
  cache?: SharedCache | null;
}

export function isMethodAllowed(method: string): boolean {
  return ALLOWED_METHODS.has(method.toUpperCase());
}

/** Decode passes applied to probe paths; bounds work on hostile input. */
const MAX_PROBE_DECODE_PASSES = 3;

export function isProbePath(pathname: string): boolean {
  // Decode repeatedly (bounded) and match every stage, so multi-encoded
  // probes such as `/%252e%65%6e%76` cannot slip past the patterns.
  let candidate = pathname;
  for (let pass = 0; pass < MAX_PROBE_DECODE_PASSES; pass += 1) {
    if (PROBE_PATH_PATTERNS.some((pattern) => pattern.test(candidate))) {
      return true;
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(candidate);
    } catch {
      // Undecodable at this stage: evaluate the current form below.
      break;
    }
    if (decoded === candidate) {
      break;
    }
    candidate = decoded;
  }
  return PROBE_PATH_PATTERNS.some((pattern) => pattern.test(candidate));
}

export function classifyTier(pathname: string): RequestTier {
  if (pathname === "/_vinext/image") {
    return "image";
  }
  if (pathname.startsWith("/_next/") || pathname.startsWith("/assets/")) {
    return "asset";
  }
  if (/\.[a-z0-9]+$/i.test(pathname)) {
    return "asset";
  }
  return "document";
}

/**
 * Interpret Cloudflare's request signals when present. Bot Management and
 * threat scores are optional platform features, so absence means "normal".
 */
export function threatLevel(cf: unknown): ThreatLevel {
  if (!cf || typeof cf !== "object") {
    return "normal";
  }
  const { threatScore, botManagement } = cf as CfSignals;
  if (typeof threatScore === "number" && threatScore >= 80) {
    return "block";
  }
  const botScore = botManagement?.score;
  if (
    typeof botScore === "number" &&
    botScore > 0 &&
    botScore < 30 &&
    !botManagement?.verifiedBot
  ) {
    return "elevated";
  }
  if (typeof threatScore === "number" && threatScore >= 30) {
    return "elevated";
  }
  return "normal";
}

/**
 * Stable per-client key. Prefers the Cloudflare-set connecting IP; otherwise
 * falls back to a coarse fingerprint hash. X-Forwarded-For alone is never
 * trusted because clients can forge it.
 */
export function clientKey(headers: Headers): string {
  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp) {
    return `ip:${cfIp}`;
  }
  const fingerprint = [
    headers.get("user-agent") ?? "",
    headers.get("accept-language") ?? "",
    headers.get("accept-encoding") ?? "",
  ].join("|");
  return `anon:${fnv1a(fingerprint)}`;
}

export function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function windowStartMs(nowMs: number, windowSeconds: number): number {
  const windowMs = windowSeconds * 1000;
  return Math.floor(nowMs / windowMs) * windowMs;
}

export function secondsUntilWindowReset(
  nowMs: number,
  windowSeconds: number,
): number {
  const windowMs = windowSeconds * 1000;
  const resetMs = windowStartMs(nowMs, windowSeconds) + windowMs;
  return Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
}

const MAX_LOCAL_COUNTER_ENTRIES = 10_000;

interface LocalCounter {
  windowStartMs: number;
  expiresAtMs: number;
  count: number;
}

const localCounters = new Map<string, LocalCounter>();

function bumpLocalCounter(
  key: string,
  nowMs: number,
  windowSeconds: number,
): number {
  const startMs = windowStartMs(nowMs, windowSeconds);
  const existing = localCounters.get(key);
  if (existing && existing.windowStartMs === startMs) {
    existing.count += 1;
    return existing.count;
  }
  if (localCounters.size >= MAX_LOCAL_COUNTER_ENTRIES) {
    pruneLocalCounters(nowMs);
  }
  localCounters.set(key, {
    windowStartMs: startMs,
    expiresAtMs: startMs + windowSeconds * 1000,
    count: 1,
  });
  return 1;
}

function pruneLocalCounters(nowMs: number): void {
  for (const [key, entry] of localCounters) {
    if (entry.expiresAtMs <= nowMs) {
      localCounters.delete(key);
    }
  }
  // Under sustained pressure from many distinct keys, resetting counters is
  // preferable to unbounded isolate memory growth.
  if (localCounters.size >= MAX_LOCAL_COUNTER_ENTRIES) {
    localCounters.clear();
  }
}

export function resetLocalCountersForTests(): void {
  localCounters.clear();
}

function defaultSharedCache(): SharedCache | null {
  const store = (globalThis as { caches?: { default?: SharedCache } }).caches;
  return store?.default ?? null;
}

function sharedCounterKey(
  tier: RequestTier,
  windowSeconds: number,
  startMs: number,
  key: string,
): string {
  return `https://abuse-guard.internal/rl/v1/${tier}/${windowSeconds}/${startMs}/${encodeURIComponent(key)}`;
}

async function readSharedCount(
  cache: SharedCache,
  cacheKeyUrl: string,
): Promise<number> {
  const cached = await cache.match(cacheKeyUrl);
  if (!cached) {
    return 0;
  }
  const value = Number.parseInt(await cached.text(), 10);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function writeSharedCount(
  ctx: WaitUntilContext,
  cache: SharedCache,
  cacheKeyUrl: string,
  count: number,
  ttlSeconds: number,
): void {
  const response = new Response(String(count), {
    headers: {
      "content-type": "text/plain",
      "cache-control": `max-age=${Math.max(1, ttlSeconds)}`,
    },
  });
  ctx.waitUntil(
    Promise.resolve(cache.put(cacheKeyUrl, response)).catch(() => undefined),
  );
}

const DENIAL_HEADERS: Readonly<Record<string, string>> = {
  "cache-control": "no-store",
  "content-type": "text/plain; charset=utf-8",
  "x-content-type-options": "nosniff",
};

export function methodNotAllowedResponse(): Response {
  return new Response("Method Not Allowed\n", {
    status: 405,
    headers: { ...DENIAL_HEADERS, allow: "GET, HEAD, OPTIONS" },
  });
}

export function probeNotFoundResponse(): Response {
  return new Response("Not Found\n", {
    status: 404,
    headers: { ...DENIAL_HEADERS },
  });
}

export function threatBlockedResponse(): Response {
  return new Response("Forbidden\n", {
    status: 403,
    headers: { ...DENIAL_HEADERS },
  });
}

export function rateLimitedResponse(retryAfterSeconds: number): Response {
  return new Response("Too Many Requests\n", {
    status: 429,
    headers: {
      ...DENIAL_HEADERS,
      "retry-after": String(Math.max(1, retryAfterSeconds)),
    },
  });
}

/**
 * Evaluate a request against the abuse rules. Returns a denial response, or
 * `null` when the request should proceed to normal handling.
 */
export async function guardRequest(
  request: Request,
  ctx: WaitUntilContext,
  options: GuardOptions = {},
): Promise<Response | null> {
  if (!isMethodAllowed(request.method)) {
    return methodNotAllowedResponse();
  }

  const url = new URL(request.url);
  if (isProbePath(url.pathname)) {
    return probeNotFoundResponse();
  }

  const level = threatLevel((request as Request & { cf?: unknown }).cf);
  if (level === "block") {
    return threatBlockedResponse();
  }

  const tier = classifyTier(url.pathname);
  const config = TIER_LIMITS[tier];
  const key = clientKey(request.headers);
  const nowMs = options.nowMs ?? Date.now();
  const elevated = level === "elevated";

  // Burst window: precise per-isolate counting; cheapest check runs first so
  // blocked floods do minimal work.
  const burstLimit = elevated ? config.burst.elevatedLimit : config.burst.limit;
  const burstCount = bumpLocalCounter(
    `${tier}:burst:${key}`,
    nowMs,
    config.burst.windowSeconds,
  );
  if (burstCount > burstLimit) {
    return rateLimitedResponse(
      secondsUntilWindowReset(nowMs, config.burst.windowSeconds),
    );
  }

  // Sustained window: local count mirrored into the shared per-colo cache so
  // isolates converge on one budget. Cache errors fail open to local counts.
  const sustainedLimit = elevated
    ? config.sustained.elevatedLimit
    : config.sustained.limit;
  const localCount = bumpLocalCounter(
    `${tier}:sustained:${key}`,
    nowMs,
    config.sustained.windowSeconds,
  );
  let effectiveCount = localCount;
  const cache =
    options.cache !== undefined ? options.cache : defaultSharedCache();
  if (cache) {
    const startMs = windowStartMs(nowMs, config.sustained.windowSeconds);
    const cacheKeyUrl = sharedCounterKey(
      tier,
      config.sustained.windowSeconds,
      startMs,
      key,
    );
    try {
      const sharedCount = await readSharedCount(cache, cacheKeyUrl);
      effectiveCount = Math.max(localCount, sharedCount + 1);
      writeSharedCount(
        ctx,
        cache,
        cacheKeyUrl,
        effectiveCount,
        secondsUntilWindowReset(nowMs, config.sustained.windowSeconds) + 5,
      );
    } catch {
      effectiveCount = localCount;
    }
  }
  if (effectiveCount > sustainedLimit) {
    return rateLimitedResponse(
      secondsUntilWindowReset(nowMs, config.sustained.windowSeconds),
    );
  }

  return null;
}
