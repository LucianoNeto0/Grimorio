import { readBoundedBody } from "./body";

const serverFunctionPath = "/_serverFn/";
const nonceHeader = "x-grimorio-csp-nonce";

export const isServerFunction = (request: Request) =>
  new URL(request.url).pathname.startsWith(serverFunctionPath);

function rpcError(status: number, headers?: HeadersInit) {
  return Response.json(
    { message: "O Grimório não pôde processar esta solicitação." },
    { status, ...(headers ? { headers } : {}) },
  );
}

export async function protectServerFunction(request: Request): Promise<Request | Response> {
  if (request.method !== "POST") return rpcError(405, { Allow: "POST" });
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return rpcError(403);
  const mime = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  const encoding = request.headers.get("content-encoding")?.toLowerCase();
  if (mime !== "application/json" || (encoding && encoding !== "identity")) return rpcError(415);

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8_000)]);
    const body = await readBoundedBody(request, 16 * 1024, signal);
    if (!body) return rpcError(413);
    const headers = new Headers(request.headers);
    headers.set("content-length", String(body.byteLength));
    return new Request(request.url, {
      method: request.method,
      signal: request.signal,
      headers,
      body,
    });
  } catch (error) {
    return rpcError(error instanceof DOMException && error.name === "TimeoutError" ? 408 : 400);
  }
}

export function attachCspNonce(request: Request, nonce: string) {
  const headers = new Headers(request.headers);
  headers.set(nonceHeader, nonce);
  return new Request(request, { headers });
}

export const readCspNonce = (headers: Headers) => headers.get(nonceHeader) ?? undefined;

export function protectResponse(response: Response, nonce?: string, isRpc = false) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  headers.set("X-Frame-Options", "DENY");
  if (isRpc || nonce || response.status >= 500) headers.set("Cache-Control", "no-store");
  if (nonce && headers.get("content-type")?.includes("text/html")) {
    headers.set(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}'`,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: blob:",
        "connect-src 'self' https://main.realtime.ably.net wss://main.realtime.ably.net https://*.fallback.ably-realtime.com wss://*.fallback.ably-realtime.com https://internet-up.ably-realtime.com wss://ws-up.ably-realtime.com",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ].join("; "),
    );
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
