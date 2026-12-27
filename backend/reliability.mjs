import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { getConfig } from "./dist/config.js";
import { app } from "./dist/app.js";
import { once } from "node:events";
import mongoose from "mongoose";
import fs from "node:fs";
import assert from "node:assert/strict";
const config = getConfig(),
  base = "http://127.0.0.1:" + config.PORT;
await mongoose.connect(config.MONGODB_URI, { autoIndex: false });
const server = app.listen(config.PORT, "127.0.0.1");
await once(server, "listening");
const client = new Client({ name: "m6", version: "1" });
const summary = { steps: [] };
const path = "../reliability.json";
function record(step) {
  summary.steps.push(step);
  fs.writeFileSync(path, JSON.stringify(summary, null, 2));
}
try {
  const token = (
    await (
      await fetch(base + "/api/eval/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diet: "veg",
          allergens: ["peanut"],
          city: "Bengaluru",
        }),
      })
    ).json()
  ).token;
  const headers = {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json",
  };
  await fetch(base + "/api/profile", {
    method: "PATCH",
    headers,
    body: JSON.stringify({ address: "M6 isolated simulation" }),
  });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
      requestInit: { headers: { Authorization: headers.Authorization } },
    }),
  );
  async function tool(name, args = {}, fail = false) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(!!result.isError, fail, name);
    return result.structuredContent;
  }
  const menus = (await tool("search_restaurants", { minSpice: 4 })).restaurants;
  const first = menus[0].dishes[0];
  const menu = (await tool("get_menu", { restaurant_id: menus[0].id }))
    .restaurants[0];
  const mild = menu.dishes.find((d) => d.spice_level < first.spice_level);
  await tool("add_to_cart", { dish_id: first.id });
  const history = [];
  for (const message of [
    "Make it two",
    "Swap both for a less spicy vegetarian dish from this same restaurant, keep two",
  ]) {
    const response = await fetch(base + "/api/genie", {
      method: "POST",
      headers,
      body: JSON.stringify({ message, history }),
      signal: AbortSignal.timeout(55000),
    });
    const events = (await response.text()).trim().split("\n").map(JSON.parse);
    const content = events.map((e) => e.text).join("");
    const cart = await tool("view_cart");
    const item = cart.items[0];
    const actual = menu.dishes.find((d) => d.id === item?.dishId);
    const pass =
      !!content &&
      item?.quantity === 2 &&
      (history.length
        ? actual?.spice_level < first.spice_level
        : item.dishId === first.id);
    record({
      message,
      content,
      tools: events.map((e) => e.trace).filter(Boolean),
      errors: events.map((e) => e.error || e.failure).filter(Boolean),
      pass,
      quantity: item?.quantity,
      spice: actual?.spice_level,
      originalSpice: first.spice_level,
    });
    if (!pass) break;
    history.push(
      { role: "user", content: message },
      { role: "assistant", content },
    );
  }
  const cart = await tool("view_cart");
  const edited = await tool("add_to_cart", {
    dish_id: cart.items[0].dishId,
    mode: "set",
    quantity: 2,
  });
  const swap = await tool("add_to_cart", {
    dish_id: mild.id,
    mode: "swap",
    replace_dish_id: edited.items[0].dishId,
    quantity: 2,
  });
  assert.equal(swap.totalPaise, mild.pricePaise * 2);
  record({
    mcpEdit: true,
    quantity: 2,
    original: first.spice_level,
    replacement: mild.spice_level,
  });
  await tool("add_to_cart", { dish_id: mild.id, mode: "set", quantity: 50 });
  const preview = await tool("preview_order");
  assert(preview.totalPaise > 200000);
  const humanApproval = (challenge) => ({
    confirmed: true,
    confirmation_id: challenge.confirmation_id,
  });
  const next = (await tool("place_order", humanApproval(preview))).result;
  assert(
    next.second &&
      next.confirmation_id !== preview.confirmation_id &&
      !next.order_id,
  );
  await tool("place_order", humanApproval(preview), true);
  const placed = (await tool("place_order", humanApproval(next))).result;
  assert(placed.order_id);
  await tool("cancel_order", { order_id: placed.order_id });
  record({
    simulatedApprovals: 2,
    replayRejected: true,
    totalPaise: placed.totalPaise,
    cancelled: true,
  });
  process.env.GENIE_TIMEOUT_MS = "1";
  const start = Date.now();
  const timeout = await fetch(base + "/api/genie", {
    method: "POST",
    headers,
    body: JSON.stringify({ message: "Find dinner", history: [] }),
    signal: AbortSignal.timeout(7000),
  });
  const body = await timeout.text();
  record({
    timeoutVerified: /timeout/i.test(body),
    elapsedMs: Date.now() - start,
  });
} finally {
  await client.close();
  server.close();
  await mongoose.disconnect();
}
