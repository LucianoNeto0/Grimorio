// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readBoundedJson } from "./body";
import {
  attachCspNonce,
  protectResponse,
  protectServerFunction,
  readCspNonce,
} from "./http-security";

const endpoint = "https://grimorio.example/_serverFn/example";

describe("web request boundary", () => {
  it("accepts the same-origin JSON request without changing its payload", async () => {
    const body = JSON.stringify({ idea: "Uma arqueira" });
    const guarded = await protectServerFunction(
      new Request(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://grimorio.example" },
        body,
      }),
    );
    expect(guarded).toBeInstanceOf(Request);
    expect(await guarded.text()).toBe(body);
  });

  it("rejects bodies above the RPC size limit and unsupported content types", async () => {
    const large = new Request(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: " ".repeat(16 * 1024 + 1),
    });
    expect(await protectServerFunction(large)).toMatchObject({ status: 413 });
    expect(
      await protectServerFunction(new Request(endpoint, { method: "POST", body: "texto" })),
    ).toMatchObject({ status: 415 });
  });

  it("keeps the create endpoint POST-only and same-origin for browser requests", async () => {
    expect(await protectServerFunction(new Request(endpoint))).toMatchObject({ status: 405 });
    const request = new Request(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://preview.example" },
      body: JSON.stringify({ idea: "Uma arqueira" }),
    });
    expect(await protectServerFunction(request)).toMatchObject({ status: 403 });
  });

  it("uses the server-generated nonce and marks RPC responses as non-cacheable", () => {
    const nonce = "request-nonce";
    expect(readCspNonce(attachCspNonce(new Request(endpoint), nonce).headers)).toBe(nonce);
    const response = protectResponse(
      new Response("<html></html>", { headers: { "content-type": "text/html" } }),
      nonce,
    );
    expect(response.headers.get("content-security-policy")).toContain(
      "script-src 'self' 'nonce-request-nonce'",
    );
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(
      protectResponse(Response.json({ ok: true }), undefined, true).headers.get("cache-control"),
    ).toBe("no-store");
  });

  it("reads a bounded JSON response and discards an oversized one", async () => {
    expect(await readBoundedJson(Response.json({ ok: true }), 32)).toEqual({ ok: true });
    expect(await readBoundedJson(Response.json({ message: "x".repeat(64) }), 32)).toBeNull();
  });
});
