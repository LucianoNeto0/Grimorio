export async function readBoundedBody(
  message: Pick<Request | Response, "headers" | "body">,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer> | null> {
  signal?.throwIfAborted();
  const length = message.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) return null;
  if (!message.body) return new Uint8Array(0);

  const reader = message.body.getReader();
  const cancel = () => void reader.cancel().catch(() => undefined);
  signal?.addEventListener("abort", cancel, { once: true });
  const buffer = new Uint8Array(maxBytes);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      signal?.throwIfAborted();
      if (done) return buffer.subarray(0, size);
      if (size + value.byteLength > maxBytes) {
        cancel();
        return null;
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
  } finally {
    signal?.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export async function readBoundedJson(response: Response, maxBytes: number): Promise<unknown> {
  try {
    const bytes = await readBoundedBody(response, maxBytes);
    return bytes
      ? (JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown)
      : null;
  } catch {
    return null;
  }
}
