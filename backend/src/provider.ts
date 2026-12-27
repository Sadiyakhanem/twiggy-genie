import { setTimeout as sleep } from "node:timers/promises";

const retryable = new Set([408, 429, 500, 502, 503, 504]);
const networkCodes = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_SOCKET",
]);

function retryAfter(response: Response) {
  const header = response.headers.get("retry-after");
  if (!header) return 0;
  const ms = /^\d+$/.test(header)
    ? Number(header) * 1000
    : Date.parse(header) - Date.now();
  return Number.isNaN(ms) ? 0 : Math.max(0, ms);
}

// Create one budget per chat turn, shared by all generation steps. Only Google
// receives this fetch implementation. A tool result already in the prompt is
// carried forward unchanged; no MCP handler is replayed.
export function geminiFetch(
  signal: AbortSignal,
  deadlineMs: number,
  observe: (reason: string, delay: number) => void,
  transport: typeof fetch = fetch,
): typeof fetch {
  let retries = 0;
  return async (url, init) => {
    const stop = init?.signal ? AbortSignal.any([signal, init.signal]) : signal;
    for (;;) {
      stop.throwIfAborted();
      const remaining = deadlineMs - Date.now();
      if (remaining <= 0)
        throw new DOMException("Turn expired", "TimeoutError");
      const attempt = new AbortController();
      // A slow first byte can be retried. Once bytes leave this adapter a
      // stream failure must end this turn, never replay partial output.
      const timer = setTimeout(
        () => attempt.abort(),
        Math.min(remaining, 12500),
      );
      let reason: string;
      let wait = 0;
      try {
        const response = await transport(url, {
          ...init,
          signal: AbortSignal.any([stop, attempt.signal]),
        });
        if (!response.ok) {
          if (!retryable.has(response.status) || retries >= 2) return response;
          reason = "HTTP " + response.status;
          wait = retryAfter(response);
          if (wait >= deadlineMs - Date.now() - 1000) return response;
          await response.body?.cancel();
        } else {
          if (!response.body) return response;
          const reader = response.body.getReader();
          const first = await reader.read();
          if (first.done) return new Response(null, response);
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(first.value);
              },
              async pull(controller) {
                const chunk = await reader.read();
                if (chunk.done) controller.close();
                else controller.enqueue(chunk.value);
              },
              cancel: (why) => reader.cancel(why),
            }),
            response,
          );
        }
      } catch (err) {
        stop.throwIfAborted();
        const code = (err as { cause?: { code?: string } })?.cause?.code;
        if (!attempt.signal.aborted && (!code || !networkCodes.has(code)))
          throw err;
        if (retries >= 2) throw err;
        reason = attempt.signal.aborted ? "first byte timeout" : code!;
      } finally {
        clearTimeout(timer);
      }
      const delay = Math.max(wait, 500 * 2 ** retries);
      if (Date.now() + delay + 1000 >= deadlineMs)
        throw new DOMException("Insufficient turn time", "TimeoutError");
      retries++;
      observe(reason, delay);
      await sleep(delay, undefined, { signal: stop });
    }
  };
}
