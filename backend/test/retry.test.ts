import { it, expect, vi } from "vitest";
import { geminiFetch } from "../src/provider.js";
import { inputs, menuFilter } from "../src/commerce.js";
const url = "https://example.invalid";
const create = (
  source: typeof fetch,
  signal = new AbortController().signal,
  window = 45000,
) => {
  const event = vi.fn();
  return {
    run: geminiFetch(signal, Date.now() + window, event, source),
    event,
  };
};
it("repeats only the failed generation and keeps the completed tool result", async () => {
  const steps: string[] = [];
  const network = vi.fn(async (_url: unknown, args?: RequestInit) => {
    steps.push(String(args?.body));
    const status = [200, 503, 502, 200, 500][steps.length - 1];
    return new Response(String(status), { status });
  });
  const { run, event } = create(network);
  const executeEdit = vi.fn(async () => "Cart version 2");
  const plan = await run(url, { method: "POST", body: "quantity edit" });
  expect(await plan.text()).toBe("200");
  const result = await executeEdit();
  expect(await (await run(url, { method: "POST", body: result })).text()).toBe(
    "200",
  );
  expect(event.mock.calls).toEqual([
    ["HTTP 503", 500],
    ["HTTP 502", 1000],
  ]);
  expect(steps).toEqual(["quantity edit", result, result, result]);
  expect(executeEdit).toHaveBeenCalledOnce();
  expect((await run(url)).status).toBe(500);
  expect(network).toHaveBeenCalledTimes(5);
});
it.each([400, 401, 403, 404])("never retries %i", async (status) => {
  const source = vi.fn(async () => new Response(null, { status }));
  expect((await create(source).run(url)).status).toBe(status);
  expect(source).toHaveBeenCalledOnce();
});
it("honors Retry-After without running past the deadline", async () => {
  const source = vi.fn(
    async () =>
      new Response(null, { status: 429, headers: { "Retry-After": "60" } }),
  );
  expect((await create(source).run(url)).status).toBe(429);
  expect(source).toHaveBeenCalledOnce();
});
it("does not reset the deadline during backoff", async () => {
  const source = vi.fn(async () => new Response(null, { status: 503 }));
  expect((await create(source, undefined, 900).run(url)).status).toBe(503);
  expect(source).toHaveBeenCalledOnce();
});
it("cancels backoff on disconnect", async () => {
  const controller = new AbortController();
  const source = vi.fn(async () => new Response(null, { status: 503 }));
  const run = geminiFetch(
    controller.signal,
    Date.now() + 45000,
    () => controller.abort(),
    source,
  );
  await expect(run(url)).rejects.toMatchObject({ name: "AbortError" });
  expect(source).toHaveBeenCalledOnce();
});
it("retries a stalled first byte, then reads the new stream", async () => {
  vi.useFakeTimers();
  try {
    const source = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        async (_, init) =>
          new Response(
            new ReadableStream({
              start(c) {
                init!.signal!.addEventListener("abort", () =>
                  c.error(Error("timed out")),
                );
              },
            }),
          ),
      )
      .mockResolvedValueOnce(new Response("ok"));
    const { run, event } = create(source);
    const response = run(url);
    await vi.advanceTimersByTimeAsync(13001);
    expect(await (await response).text()).toBe("ok");
    expect(event).toHaveBeenCalledWith("first byte timeout", 500);
  } finally {
    vi.useRealTimers();
  }
});
it("never replays a partial stream", async () => {
  let sent = false;
  const source = vi.fn(
    async () =>
      new Response(
        new ReadableStream({
          pull(c) {
            if (sent) c.error(Error("lost stream"));
            else {
              sent = true;
              c.enqueue(new TextEncoder().encode("partial"));
            }
          },
        }),
      ),
  );
  const response = await create(source).run(url);
  await expect(response.text()).rejects.toThrow("lost stream");
  expect(source).toHaveBeenCalledOnce();
});
it("separates diet and listed allergens from words while retaining all other filters", () => {
  const original = inputs.search_restaurants.parse({
    query: "Jain gluten-free dosa",
    allergens: ["peanut"],
    maxPricePaise: 20000,
    maxEtaMinutes: 25,
    cuisine: "South Indian",
  });
  expect(menuFilter(original)).toEqual({
    options: { ...original, query: "dosa", allergens: ["peanut", "gluten"] },
    jain: true,
  });
  expect(
    menuFilter(inputs.search_restaurants.parse({ cuisine: "Jain" })),
  ).toMatchObject({ jain: true, options: { cuisine: undefined } });
  expect(
    menuFilter(inputs.search_restaurants.parse({ query: "chicken biryani" }))
      .options.query,
  ).toBe("chicken biryani");
});
