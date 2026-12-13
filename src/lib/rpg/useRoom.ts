import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { RoomRequest, RoomState, Reply, RoomEvent, Entry, Session } from "./room";

function post(input: RoomRequest, signal: AbortSignal) {
  return fetch("/api/sala", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    signal,
    keepalive: input.action === "leave",
  });
}
export async function sendRoom(input: RoomRequest): Promise<Reply> {
  try {
    const response = await post(input, AbortSignal.timeout(15000));
    if (response.ok) return await response.json();
  } catch {
    /* offline */
  }
  return { ok: false, error: "Não foi possível conectar à sala." };
}

async function stream(
  session: Session,
  signal: AbortSignal,
  ready: () => void,
  receive: (event: RoomEvent) => void,
) {
  const res = await post({ ...session, action: "listen" }, signal);
  if (!res.ok || !res.body) throw Error();
  if (res.headers.get("content-type")?.includes("application/json")) {
    const reply: Reply = await res.json();
    if (!reply.ok) {
      if (reply.ended) throw new Ended(reply.error);
      throw Error();
    }
    if (!reply.token) throw Error();
    const query = new URLSearchParams({
      v: "1.1",
      channels: reply.channel,
      accessToken: reply.token,
    });
    signal.throwIfAborted();
    return new Promise<void>((resolve) => {
      const source = new EventSource("https://main.realtime.ably.net/sse?" + query);
      const close = () => {
        source.close();
        resolve();
      };
      signal.addEventListener("abort", close, { once: true });
      source.onopen = ready;
      source.onerror = close;
      source.onmessage = (e) => {
        const envelope = JSON.parse(e.data);
        if (envelope.name === "room") receive(JSON.parse(envelope.data));
      };
    });
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return;
      const lines = (buffer + chunk.value).split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data.startsWith("subscribe,")) ready();
        if (data.startsWith("message,")) receive(JSON.parse(data.slice(data.indexOf(",", 8) + 1)));
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

class Ended extends Error {}
type FeedItem = Entry | { kind: "notice"; id: string; text: string };
export function useRoom(initial: Extract<Reply, { ok: true }>, exit: () => void) {
  const [state, setState] = useState(initial.state);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [connected, setConnected] = useState(false);
  const session = initial.session;
  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let channel = initial.channel;
    let members = initial.state.members;
    let listening = false;
    let refresh = false;
    let controller: AbortController;
    let version = initial.state.version;
    function append(item: FeedItem) {
      setFeed((old) => [...old.slice(-299), item]);
    }
    function apply(next: RoomState, notice?: string) {
      if (stopped || next.version <= version) return;
      version = next.version;
      members = next.members;
      setState(next);
      if (notice) append({ kind: "notice", text: notice, id: crypto.randomUUID() });
    }
    async function pulse() {
      const result = await sendRoom({ ...session, action: "pulse" });
      if (stopped) return;
      if (!result.ok) {
        if (result.ended) {
          toast.error(result.error);
          exit();
        } else controller.abort();
      } else {
        apply(result.state);
        if (result.channel !== channel && result.state.version >= version) {
          channel = result.channel;
          refresh = true;
          controller.abort();
        }
      }
    }
    function connect() {
      if (stopped) return;
      controller = new AbortController();
      const signal = controller.signal;
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      void stream(
        session,
        signal,
        () => {
          window.clearTimeout(timeout);
          if (stopped) return;
          listening = true;
          setConnected(true);
          void pulse();
        },
        (event) => {
          if (stopped) return;
          if (event.kind === "state") {
            if (event.state.version <= version) return;
            const hasLeft = members.some((m) => !event.state.members.some((n) => n.id === m.id));
            apply(event.state, event.notice);
            if (hasLeft) void pulse();
            return;
          }
          append(event);
        },
      )
        .catch((error) => {
          if (!stopped && error instanceof Ended) {
            toast.error(error.message);
            exit();
          }
        })
        .finally(() => {
          window.clearTimeout(timeout);
          if (stopped) return;
          listening = false;
          setConnected(false);
          retry = window.setTimeout(connect, refresh ? 0 : 2500);
          refresh = false;
        });
    }
    connect();
    const timer = window.setInterval(() => {
      if (listening) void pulse();
    }, 20000);
    const offline = () => controller.abort();
    const online = () => {
      void pulse();
      controller.abort();
    };
    const leave = (e: PageTransitionEvent) => {
      if (!e.persisted) void sendRoom({ ...session, action: "leave" });
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      stopped = true;
      controller.abort();
      window.clearTimeout(retry);
      window.clearInterval(timer);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [initial, session, exit]);
  return { state, feed, connected };
}
