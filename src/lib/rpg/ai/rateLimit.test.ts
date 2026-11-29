// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { reserveAiRequest } from "./rateLimit";

const { readHeader } = vi.hoisted(() => ({ readHeader: vi.fn() }));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeader: readHeader }));

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://fixture.upstash.io");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
  readHeader.mockImplementation((name: string) =>
    name === "x-vercel-forwarded-for" ? "192.0.2.10" : undefined,
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("reserves one atomic quota with an environment-specific namespace", async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ result: [1, 0] }),
  );
  vi.stubGlobal("fetch", fetch);
  expect(await reserveAiRequest()).toEqual({ ok: true });
  expect(fetch).toHaveBeenCalledTimes(1);
  const body = String(fetch.mock.calls[0]?.[1].body);
  expect(body).toContain("grimorio:ai:preview:global:daily");
  expect(body).not.toContain("192.0.2.10");
  expect(fetch.mock.calls[0]?.[1].redirect).toBe("error");
});

it("distinguishes quota exhaustion from a missing trusted identity", async () => {
  const fetch = vi.fn(async () => Response.json({ result: [0, 3] }));
  vi.stubGlobal("fetch", fetch);
  expect(await reserveAiRequest()).toMatchObject({ category: "rate_limit" });
  readHeader.mockReturnValue(undefined);
  expect(await reserveAiRequest()).toMatchObject({ category: "rate_limit_store" });
  expect(readHeader.mock.calls.every(([name]) => name === "x-vercel-forwarded-for")).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
});
