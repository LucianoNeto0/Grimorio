import { readdir, readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import process from "node:process";

const root = resolve(process.argv[2] || "dist/mobile/client");
const identifiers = [
  /ABLY_API_KEY/i,
  /GEMINI_API_KEY/i,
  /GROQ_API_KEY/i,
  /NVIDIA_API_KEY/i,
  /OPENROUTER_API_KEY/i,
  /UPSTASH_REDIS_REST_(?:URL|TOKEN|KV_REST_API_(?:URL|TOKEN))/i,
];
const forbidden = [
  ...(process.argv.includes("--values-only") ? [] : identifiers),
  /AIza[0-9A-Za-z_-]{30,}/,
  /gsk_[A-Za-z0-9]{20,}/,
  /nvapi-[A-Za-z0-9_-]{20,}/,
  /sk-or-v1-[A-Fa-f0-9]{32,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/,
];
const configuredSecrets = [
  "ABLY_API_KEY",
  "GROQ_API_KEY",
  "GEMINI_API_KEY",
  "NVIDIA_API_KEY",
  "OPENROUTER_API_KEY",
  "UPSTASH_REDIS_REST_TOKEN",
  "UPSTASH_REDIS_REST_KV_REST_API_TOKEN",
]
  .map((key) => process.env[key]?.trim())
  .filter((value) => value && value.length >= 12);
const findings = [];

async function walk(path) {
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const fullPath = join(path, entry.name);
    if (entry.isDirectory()) {
      await walk(fullPath);
    } else if (entry.isFile()) {
      const content = (await readFile(fullPath)).toString("latin1");
      if (
        forbidden.some((pattern) => pattern.test(content)) ||
        configuredSecrets.some((secret) => content.includes(secret))
      )
        findings.push(fullPath);
    }
  }
}

try {
  if (!(await stat(root)).isDirectory()) throw new Error("scan target is not a directory");
  await walk(root);
} catch (error) {
  console.error(`Bundle secret scan could not inspect ${root}: ${error.message}`);
  process.exit(2);
}

if (findings.length) {
  console.error(
    `Bundle secret scan failed: suspicious credential markers found in ${findings.length} file(s).`,
  );
  for (const path of findings) console.error(`- ${path}`);
  process.exit(1);
}
console.log(`Bundle secret scan passed (${root}).`);
