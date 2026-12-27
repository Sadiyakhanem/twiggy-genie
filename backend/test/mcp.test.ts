import { it, expect, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import mongoose from "mongoose";
import { once } from "node:events";
import { app } from "../src/app.js";
import { getConfig } from "../src/config.js";
import { Confirmation } from "../src/models.js";

it.skipIf(process.env.VERIFY_ATLAS !== "1")(
  "MCP SDK over authenticated HTTP with Atlas",
  async () => {
    const http = app.listen(0, "127.0.0.1");
    const clients: Client[] = [];
    try {
      await once(http, "listening");
      const addr = http.address();
      if (!addr || typeof addr === "string") throw Error("HTTP listener");
      const base = "http://127.0.0.1:" + addr.port;
      await mongoose.connect(getConfig().MONGODB_URI, {
        autoIndex: false,
        serverSelectionTimeoutMS: 8000,
      });
      const now = Date.now();
      vi.spyOn(Date, "now").mockReturnValue(
        now - (now % 86400000) + 31 * 3600000,
      );
      for (const method of ["GET", "POST", "DELETE"]) {
        for (const authorization of ["", "Bearer invalid"]) {
          const response = await fetch(base + "/mcp", {
            method,
            headers: { authorization },
          });
          expect(response.status).toBe(401);
        }
      }
      async function fresh(profile = {}) {
        const response = await fetch(base + "/api/eval/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            city: "Bengaluru",
            diet: "nonveg",
            allergens: [],
            ...profile,
          }),
        });
        expect(response.status).toBe(201);
        const { token } = await response.json();
        const headers = { Authorization: "Bearer " + token };
        const patch = await fetch(base + "/api/profile", {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            address: "MCP isolated simulation",
            lat: 13,
            lng: 77.6,
          }),
        });
        expect(patch.status).toBe(200);
        const client = new Client({ name: "twiggy-verifier", version: "1" });
        clients.push(client);
        await client.connect(
          new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
            requestInit: { headers },
          }),
        );
        return client;
      }
      const a = await fresh(),
        b = await fresh();
      const { tools } = await a.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([
        "add_to_cart",
        "cancel_order",
        "get_menu",
        "place_order",
        "preview_order",
        "search_restaurants",
        "track_order",
        "view_cart",
      ]);
      expect(tools.every((t) => t.outputSchema && t.inputSchema)).toBe(true);
      async function call(name: string, args = {}, client = a, fail = false) {
        const result = await client.callTool({ name, arguments: args });
        if (Boolean(result.isError) !== fail)
          throw Error(
            name +
              " unexpected result " +
              (result.isError
                ? JSON.stringify(result.content).slice(0, 220)
                : "success"),
          );
        return result.structuredContent as any;
      }
      const { restaurants } = await call("search_restaurants");
      expect(restaurants.length).toBeGreaterThan(0);
      expect(JSON.stringify(restaurants)).not.toContain('"description"');
      const menu = (
        await call("get_menu", { restaurant_id: restaurants[0].id })
      ).restaurants[0];
      const [one, two] = menu.dishes;
      const dish_id = one.id;
      await call("add_to_cart", { dish_id });
      await call("add_to_cart", { dish_id, mode: "set", quantity: 2 });
      const preview = async () => ({
        confirmed: true,
        confirmation_id: (await call("preview_order")).confirmation_id,
      });
      const stale = await preview();
      const swap = await call("add_to_cart", {
        dish_id: two.id,
        replace_dish_id: dish_id,
        mode: "swap",
      });
      expect(swap.totalPaise).toBe(two.pricePaise);
      await call("place_order", stale, a, true);
      expect((await call("view_cart", {}, b)).items).toHaveLength(0);
      await call("place_order", { confirmed: true }, a, true);
      const expired = await preview();
      await Confirmation.updateOne(
        { token: expired.confirmation_id },
        { expiresAt: new Date(0) },
      );
      await call("place_order", expired, a, true);
      const proof = await preview();
      await call("place_order", proof, b, true);
      const { order_id } = (await call("place_order", proof)).result;
      await call("place_order", proof, a, true);
      await call("track_order", { order_id }, b, true);
      await call("cancel_order", { order_id }, b, true);
      expect((await call("track_order", { order_id })).status).toBe("PLACED");
      expect((await call("cancel_order", { order_id })).status).toBe(
        "CANCELLED",
      );
      await call("add_to_cart", { dish_id, quantity: 50 });
      const challenge = (await call("place_order", await preview())).result;
      expect(challenge.second).toBe(true);
      const approved = {
        confirmed: true,
        confirmation_id: challenge.confirmation_id,
      };
      const high = (await call("place_order", approved)).result;
      expect(high.totalPaise).toBeGreaterThan(200000);
      await call("cancel_order", { order_id: high.order_id });
      const dishes = restaurants.flatMap((r: any) => r.dishes);
      for (const [profile, dish] of [
        [{ diet: "veg" }, dishes.find((d: any) => d.veg_type === "nonveg")],
        [
          { allergens: ["dairy"] },
          dishes.find((d: any) => d.allergens.includes("dairy")),
        ],
        [{ budget: 1 }, one],
      ]) {
        const restricted = await fresh(profile);
        await call("add_to_cart", { dish_id: dish.id }, restricted, true);
        expect((await call("view_cart", {}, restricted)).items).toHaveLength(0);
      }
    } finally {
      await Promise.allSettled(clients.map((c) => c.close()));
      http.close();
      vi.restoreAllMocks();
      await mongoose.disconnect();
    }
  },
  120000,
);
