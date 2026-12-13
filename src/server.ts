import { randomBytes } from "node:crypto";
import { renderErrorPage } from "./lib/error-page";
import {
  attachCspNonce,
  isServerFunction,
  protectResponse,
  protectServerFunction,
} from "./lib/server/http-security";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

function safeFailure(isRpc: boolean, status = 500) {
  console.error(
    JSON.stringify({
      event: "http_request_failed",
      surface: isRpc ? "server_function" : "page",
      status,
    }),
  );
  return isRpc
    ? Response.json({ message: "O Grimório está temporariamente indisponível." }, { status })
    : new Response(renderErrorPage(), {
        status,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
}

// Hosting handles response compression. Keep the response stream uncompressed here.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const room = new URL(request.url).pathname === "/api/sala";
    const rpc = room || isServerFunction(request);
    const nonce =
      import.meta.env.PROD && import.meta.env.VITE_ENABLE_AI === "true" && !rpc
        ? randomBytes(18).toString("base64")
        : undefined;
    try {
      const guarded = rpc
        ? await protectServerFunction(request)
        : nonce
          ? attachCspNonce(request, nonce)
          : request;
      if (guarded instanceof Response) return protectResponse(guarded, undefined, true);
      if (room) {
        const { roomApi } = await import("./lib/server/room-api");
        return protectResponse(await roomApi(guarded), undefined, true);
      }
      const handler = await getServerEntry();
      const response = await handler.fetch(guarded, env, ctx);
      if (response.status >= 500) {
        void response.body?.cancel().catch(() => undefined);
        return protectResponse(safeFailure(rpc, response.status), nonce, rpc);
      }
      return protectResponse(response, nonce, rpc);
    } catch {
      return protectResponse(safeFailure(rpc), nonce, rpc);
    }
  },
};
