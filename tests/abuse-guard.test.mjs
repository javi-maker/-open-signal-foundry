import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import {
  TIER_LIMITS,
  classifyTier,
  clientKey,
  guardRequest,
  isMethodAllowed,
  isProbePath,
  methodNotAllowedResponse,
  rateLimitedResponse,
  resetLocalCountersForTests,
  secondsUntilWindowReset,
  threatLevel,
  windowStartMs,
} from "../worker/abuse-guard.ts";

function makeContext() {
  const pending = [];
  return {
    ctx: {
      waitUntil(promise) {
        pending.push(promise);
      },
    },
    flush: () => Promise.all(pending),
  };
}

function makeSharedCacheStub(initialEntries = {}) {
  const store = new Map(Object.entries(initialEntries));
  return {
    store,
    async match(key) {
      const value = store.get(key);
      return value === undefined ? undefined : new Response(String(value));
    },
    async put(key, response) {
      store.set(key, await response.text());
    },
  };
}

function makeRequest(path, { method = "GET", headers = {}, cf } = {}) {
  const request = new Request(`https://example.com${path}`, {
    method,
    headers,
  });
  if (cf !== undefined) {
    Object.defineProperty(request, "cf", { value: cf });
  }
  return request;
}

beforeEach(() => {
  resetLocalCountersForTests();
});

test("method allowlist accepts read methods only", () => {
  assert.equal(isMethodAllowed("GET"), true);
  assert.equal(isMethodAllowed("head"), true);
  assert.equal(isMethodAllowed("OPTIONS"), true);
  assert.equal(isMethodAllowed("POST"), false);
  assert.equal(isMethodAllowed("PUT"), false);
  assert.equal(isMethodAllowed("DELETE"), false);
});

test("probe paths are detected, real site paths are not", () => {
  for (const probe of [
    "/wp-login.php",
    "/wp-admin/setup-config.php",
    "/xmlrpc.php",
    "/index.php",
    "/phpmyadmin/",
    "/cgi-bin/test",
    "/.env",
    "/.env.production",
    "/.git/config",
    "/app/.ssh/id_rsa",
    "/backup.sql",
    "/vendor/phpunit/phpunit/src/Util/PHP/eval-stdin.php",
  ]) {
    assert.equal(isProbePath(probe), true, `expected probe: ${probe}`);
  }
  for (const legit of [
    "/",
    "/window.svg",
    "/_vinext/image",
    "/_next/static/chunk.js",
    "/.well-known/security.txt",
    "/docs/environment",
  ]) {
    assert.equal(isProbePath(legit), false, `expected legit: ${legit}`);
  }
});

test("percent-encoded probe paths are decoded before matching", () => {
  assert.equal(isProbePath("/%77p-login.php"), true);
  assert.equal(isProbePath("/%2e%65%6e%76"), true);
  // Double- and triple-encoded forms must not evade the patterns.
  assert.equal(isProbePath("/%252e%65%6e%76"), true);
  assert.equal(isProbePath("/%25252e%65%6e%76"), true);
});

test("tier classification separates documents, images, and assets", () => {
  assert.equal(classifyTier("/"), "document");
  assert.equal(classifyTier("/about"), "document");
  assert.equal(classifyTier("/_vinext/image"), "image");
  assert.equal(classifyTier("/_next/static/chunk.js"), "asset");
  assert.equal(classifyTier("/assets/logo.png"), "asset");
  assert.equal(classifyTier("/favicon.svg"), "asset");
});

test("client key prefers CF-Connecting-IP and never trusts X-Forwarded-For", () => {
  const withCfIp = new Headers({
    "cf-connecting-ip": "203.0.113.5",
    "x-forwarded-for": "10.0.0.1",
  });
  assert.equal(clientKey(withCfIp), "ip:203.0.113.5");

  const forgedOnly = new Headers({
    "x-forwarded-for": "10.0.0.1",
    "user-agent": "agent-a",
  });
  const key = clientKey(forgedOnly);
  assert.match(key, /^anon:[0-9a-f]{8}$/);
  assert.equal(key.includes("10.0.0.1"), false);

  const sameFingerprint = new Headers({ "user-agent": "agent-a" });
  const otherFingerprint = new Headers({ "user-agent": "agent-b" });
  assert.equal(clientKey(forgedOnly), clientKey(sameFingerprint));
  assert.notEqual(clientKey(sameFingerprint), clientKey(otherFingerprint));
});

test("window math aligns starts and reset seconds", () => {
  assert.equal(windowStartMs(60_500, 60), 60_000);
  assert.equal(windowStartMs(119_999, 60), 60_000);
  assert.equal(windowStartMs(120_000, 60), 120_000);
  assert.equal(secondsUntilWindowReset(60_500, 60), 60);
  assert.equal(secondsUntilWindowReset(119_000, 60), 1);
  assert.equal(secondsUntilWindowReset(119_999, 60), 1);
});

test("threat level interprets optional Cloudflare signals", () => {
  assert.equal(threatLevel(undefined), "normal");
  assert.equal(threatLevel({}), "normal");
  assert.equal(threatLevel({ threatScore: 85 }), "block");
  assert.equal(threatLevel({ threatScore: 40 }), "elevated");
  assert.equal(threatLevel({ botManagement: { score: 5 } }), "elevated");
  assert.equal(
    threatLevel({ botManagement: { score: 5, verifiedBot: true } }),
    "normal",
  );
  assert.equal(threatLevel({ botManagement: { score: 0 } }), "normal");
  assert.equal(threatLevel({ botManagement: { score: 75 } }), "normal");
});

test("denial responses carry safe headers", () => {
  const blocked = methodNotAllowedResponse();
  assert.equal(blocked.status, 405);
  assert.equal(blocked.headers.get("allow"), "GET, HEAD, OPTIONS");
  assert.equal(blocked.headers.get("cache-control"), "no-store");

  const limited = rateLimitedResponse(42);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "42");
  assert.equal(limited.headers.get("cache-control"), "no-store");
  assert.equal(limited.headers.get("x-content-type-options"), "nosniff");
});

test("guardRequest rejects disallowed methods and probe paths", async () => {
  const { ctx } = makeContext();
  const post = await guardRequest(
    makeRequest("/", { method: "POST" }),
    ctx,
    { cache: null },
  );
  assert.equal(post?.status, 405);

  const probe = await guardRequest(
    makeRequest("/wp-login.php"),
    ctx,
    { cache: null },
  );
  assert.equal(probe?.status, 404);
});

test("guardRequest blocks high-threat clients outright", async () => {
  const { ctx } = makeContext();
  const denial = await guardRequest(
    makeRequest("/", { cf: { threatScore: 92 } }),
    ctx,
    { cache: null },
  );
  assert.equal(denial?.status, 403);
});

test("document burst limit returns 429 once exceeded", async () => {
  const { ctx } = makeContext();
  const limit = TIER_LIMITS.document.burst.limit;
  const nowMs = 1_000_000;
  const headers = { "cf-connecting-ip": "203.0.113.60" };

  for (let i = 0; i < limit; i += 1) {
    const denial = await guardRequest(makeRequest("/", { headers }), ctx, {
      cache: null,
      nowMs,
    });
    assert.equal(denial, null, `request ${i + 1} should pass`);
  }
  const denial = await guardRequest(makeRequest("/", { headers }), ctx, {
    cache: null,
    nowMs,
  });
  assert.equal(denial?.status, 429);
  assert.ok(Number(denial?.headers.get("retry-after")) >= 1);
});

test("image tier is stricter than the document tier", async () => {
  const { ctx } = makeContext();
  const limit = TIER_LIMITS.image.burst.limit;
  assert.ok(limit < TIER_LIMITS.document.burst.limit);
  const nowMs = 2_000_000;
  const headers = { "cf-connecting-ip": "203.0.113.61" };

  let denial = null;
  for (let i = 0; i < limit + 1; i += 1) {
    denial = await guardRequest(
      makeRequest("/_vinext/image?url=%2Fx.png&w=640&q=75", { headers }),
      ctx,
      { cache: null, nowMs },
    );
  }
  assert.equal(denial?.status, 429);
});

test("elevated bot signals shrink the request budget", async () => {
  const { ctx } = makeContext();
  const elevatedLimit = TIER_LIMITS.document.burst.elevatedLimit;
  const nowMs = 3_000_000;
  const headers = { "cf-connecting-ip": "203.0.113.62" };
  const cf = { botManagement: { score: 3, verifiedBot: false } };

  let denial = null;
  for (let i = 0; i < elevatedLimit + 1; i += 1) {
    denial = await guardRequest(makeRequest("/", { headers, cf }), ctx, {
      cache: null,
      nowMs,
    });
  }
  assert.equal(denial?.status, 429);
});

test("burst window resets after it elapses", async () => {
  const { ctx } = makeContext();
  const { windowSeconds, limit } = TIER_LIMITS.document.burst;
  const headers = { "cf-connecting-ip": "203.0.113.63" };
  const nowMs = 4_000_000;

  for (let i = 0; i < limit + 1; i += 1) {
    await guardRequest(makeRequest("/", { headers }), ctx, {
      cache: null,
      nowMs,
    });
  }
  const nextWindow = await guardRequest(makeRequest("/", { headers }), ctx, {
    cache: null,
    nowMs: nowMs + windowSeconds * 1000,
  });
  assert.equal(nextWindow, null);
});

test("sustained limit converges through the shared cache", async () => {
  const { ctx, flush } = makeContext();
  const cache = makeSharedCacheStub();
  const { limit, windowSeconds } = TIER_LIMITS.document.sustained;
  const nowMs = 5_000_000;
  const headers = { "cf-connecting-ip": "203.0.113.64" };

  // Another isolate in the colo already spent all but one of the budget.
  const startMs = windowStartMs(nowMs, windowSeconds);
  const sharedKey = `https://abuse-guard.internal/rl/v1/document/${windowSeconds}/${startMs}/${encodeURIComponent("ip:203.0.113.64")}`;
  cache.store.set(sharedKey, String(limit - 1));

  const first = await guardRequest(makeRequest("/", { headers }), ctx, {
    cache,
    nowMs,
  });
  assert.equal(first, null, "request that reaches the limit still passes");
  await flush();
  assert.equal(cache.store.get(sharedKey), String(limit));

  const second = await guardRequest(makeRequest("/", { headers }), ctx, {
    cache,
    nowMs,
  });
  assert.equal(second?.status, 429);
});

test("shared cache failures fail open to local counting", async () => {
  const { ctx } = makeContext();
  const brokenCache = {
    async match() {
      throw new Error("cache unavailable");
    },
    async put() {
      throw new Error("cache unavailable");
    },
  };
  const denial = await guardRequest(
    makeRequest("/", { headers: { "cf-connecting-ip": "203.0.113.65" } }),
    ctx,
    { cache: brokenCache, nowMs: 6_000_000 },
  );
  assert.equal(denial, null);
});
