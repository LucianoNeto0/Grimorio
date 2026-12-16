import { getRequestHeader } from "@tanstack/react-start/server";
import { isIP } from "node:net";

import type { AiErrorCategory } from "./types";
import { readBoundedJson } from "../../server/body";

const reserveScript = `
local burst = tonumber(redis.call('GET', KEYS[1]) or '0')
local daily = tonumber(redis.call('GET', KEYS[2]) or '0')
local global = tonumber(redis.call('GET', KEYS[3]) or '0')
if burst >= tonumber(ARGV[1]) then return {0, 1} end
if daily >= tonumber(ARGV[2]) then return {0, 2} end
if global >= tonumber(ARGV[3]) then return {0, 3} end
if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[4])) end
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], tonumber(ARGV[5])) end
if redis.call('INCR', KEYS[3]) == 1 then redis.call('EXPIRE', KEYS[3], tonumber(ARGV[5])) end
return {1, 0}
`;

export type RateLimitResult =
  | { ok: true }
  | {
      ok: false;
      category: Extract<AiErrorCategory, "rate_limit" | "rate_limit_store">;
      retryable: boolean;
    };

const getRedisConfig = () => ({
  url:
    process.env["UPSTASH_REDIS_REST_URL"]?.trim() ||
    process.env["UPSTASH_REDIS_REST_KV_REST_API_URL"]?.trim(),
  token:
    process.env["UPSTASH_REDIS_REST_TOKEN"]?.trim() ||
    process.env["UPSTASH_REDIS_REST_KV_REST_API_TOKEN"]?.trim(),
});

function requestIdentity() {
  if (process.env["NODE_ENV"] !== "production") return "local-development";
  if (process.env["VERCEL"] !== "1") return undefined;
  const ip = getRequestHeader("x-vercel-forwarded-for")?.trim();
  if (!ip || ip.includes("%") || !isIP(ip)) return undefined;
  return isIP(ip) === 6 ? new URL(`https://[${ip}]`).hostname : ip;
}

function validUpstashUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "redis:" || url.protocol === "rediss:") &&
      url.hostname.endsWith(".upstash.io") &&
      (url.protocol !== "https:" ||
        (!url.username && !url.password && !url.port && !url.search && !url.hash))
    );
  } catch {
    return false;
  }
}

/**
 * Upstash exposes the same database through its HTTPS REST endpoint and through
 * a Redis TLS connection string (`rediss://`). This module uses REST only, so
 * accept either dashboard value without ever forwarding Redis credentials in a
 * URL to an HTTP request.
 */
function toUpstashRestUrl(value: string) {
  const url = new URL(value);
  if (url.protocol === "https:") return url.toString().replace(/\/$/, "");
  return `https://${url.hostname}`;
}

async function redisCommand(url: string, token: string, command: unknown[], timeoutMs = 2_000) {
  const response = await fetch(url.replace(/\/$/, ""), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "error",
  });
  const payload = response.ok ? await readBoundedJson(response, 8 * 1024) : null;
  if (!response.ok || !payload || typeof payload !== "object" || !("result" in payload)) {
    throw new Error(`Redis HTTP ${response.status}`);
  }
  return payload.result;
}

export async function reserveAiRequest(): Promise<RateLimitResult> {
  const { url, token } = getRedisConfig();
  const production = process.env["NODE_ENV"] === "production";
  if (!url || !token) {
    if (!production) return { ok: true };
    console.error(JSON.stringify({ event: "ai_rate_limit", category: "configuration" }));
    return { ok: false, category: "rate_limit_store", retryable: true };
  }
  if (!validUpstashUrl(url)) {
    console.error(JSON.stringify({ event: "ai_rate_limit", category: "configuration" }));
    return { ok: false, category: "rate_limit_store", retryable: false };
  }
  const restUrl = toUpstashRestUrl(url);

  const ip = requestIdentity();
  if (!ip) return { ok: false, category: "rate_limit_store", retryable: true };

  let globalDailyLimit: number;
  try {
    globalDailyLimit = Number(process.env["AI_GLOBAL_DAILY_LIMIT"] || 120);
    if (!Number.isInteger(globalDailyLimit) || globalDailyLimit < 1)
      throw new Error("Invalid limit");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
    const ipHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 32);
    const environment = process.env["VERCEL_ENV"] ?? (production ? "production" : "development");
    const namespace = environment === "production" ? "grimorio:ai" : `grimorio:ai:${environment}`;
    const burstKey = `${namespace}:ip:burst:${ipHash}`;
    const dailyKey = `${namespace}:ip:daily:${ipHash}`;
    const globalKey = `${namespace}:global:daily`;
    const result = await redisCommand(restUrl, token, [
      "EVAL",
      reserveScript,
      "3",
      burstKey,
      dailyKey,
      globalKey,
      "2",
      "10",
      String(globalDailyLimit),
      String(10 * 60),
      String(24 * 60 * 60),
    ]);
    if (Array.isArray(result) && result[0] === 0 && [1, 2, 3].includes(result[1])) {
      return { ok: false, category: "rate_limit", retryable: true };
    }
    if (!Array.isArray(result) || result[0] !== 1) throw new Error("Invalid quota response");

    // Reservas aceitas são contabilizadas mesmo se houver falha ou timeout no provedor.
    return { ok: true };
  } catch {
    console.error(JSON.stringify({ event: "ai_rate_limit", category: "rate_limit_store" }));
    return { ok: false, category: "rate_limit_store", retryable: true };
  }
}
