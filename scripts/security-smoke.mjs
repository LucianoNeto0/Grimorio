import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { readdir, readFile } from "node:fs/promises";
import { toJSONAsync } from "seroval";

// Exercise the compiled handler in process. No deployment, secrets or network calls.
const entry = resolve(process.argv[2] ?? ".vercel/output/functions/__server.func/index.mjs");
const { default: app } = await import(pathToFileURL(entry).href);

const origin = "https://grimorio.example";
async function checkDocument() {
  const reply = await app.fetch(new Request(origin));
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.get("x-content-type-options"), "nosniff");
  assert.equal(reply.headers.get("x-frame-options"), "DENY");
  assert.equal(reply.headers.get("cache-control"), "no-store");
  const csp = reply.headers.get("content-security-policy");
  assert.ok(csp?.includes("frame-ancestors 'none'"));
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(nonce);
  const html = await reply.text();
  const inlineScripts = [...html.matchAll(/<script\b([^>]*)>/g)].filter(
    ([, attrs]) => !/\ssrc=/.test(attrs),
  );
  assert.ok(inlineScripts.length > 0, "SSR hydration scripts were not detected");
  for (const [, attrs] of inlineScripts)
    assert.ok(attrs.includes(`nonce="${nonce}"`), "SSR script lacks the declared nonce");
  return nonce;
}
assert.notEqual(await checkDocument(), await checkDocument(), "CSP nonce must vary per response");

const resolver = (await readdir(dirname(entry))).find((name) =>
  name.includes("tanstack-start-server-fn-resolver"),
);
assert.ok(resolver);
const manifest = await readFile(resolve(dirname(entry), resolver), "utf8");
const rpcId = manifest.match(/"([a-f0-9]+)":\s*\{\s*functionName: "generateCharacter_/m)?.[1];
assert.ok(rpcId);
process.env.AI_GENERATION_ENABLED = "false";
const rpc = await app.fetch(
  new Request(`${origin}/_serverFn/${rpcId}`, {
    method: "POST",
    headers: {
      origin,
      "sec-fetch-site": "same-origin",
      "content-type": "application/json",
      "x-tsr-serverFn": "true",
    },
    body: JSON.stringify(await toJSONAsync({ data: { idea: "Uma arqueira", level: 1 } })),
  }),
);
assert.equal(rpc.status, 200);
assert.equal(rpc.headers.get("cache-control"), "no-store");
assert.match(await rpc.text(), /IA está desativada/);
console.log("Security smoke passed against the local production build.");
