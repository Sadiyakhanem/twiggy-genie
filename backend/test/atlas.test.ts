import { it, expect, vi } from "vitest";
import mongoose from "mongoose";
import { getConfig } from "../src/config.js";
import { commerce } from "../src/commerce.js";
import { User, Order, Confirmation } from "../src/models.js";
it.skipIf(process.env.VERIFY_ATLAS !== "1")(
  "isolated seeded checkout",
  async () => {
    try {
      await mongoose.connect(getConfig().MONGODB_URI, {
        serverSelectionTimeoutMS: 8000,
        autoIndex: false,
      });
      const now = Date.now();
      vi.spyOn(Date, "now").mockReturnValue(
        now - (now % 86400000) + 31 * 3600000,
      );
      const fresh = () =>
        User.create({
          city: "Bengaluru",
          diet: "nonveg",
          isEval: true,
          address: "Phase 3 isolated simulation",
          lat: 13,
          lng: 77.6,
        });
      const a = await fresh(),
        b = await fresh();
      const call = (name: string, input = {}, id = a.id) =>
        commerce[name](id, input);
      const [restaurant] = await call("search_restaurants");
      const [menu] = await call("get_menu", { restaurant_id: restaurant.id });
      const dish_id = menu.dishes[0].id;
      expect((await call("add_to_cart", { dish_id })).totalPaise).toBe(
        menu.dishes[0].pricePaise,
      );
      expect((await call("view_cart", {}, b.id)).items).toHaveLength(0);
      const preview = async () => ({
        confirmation_id: (await call("preview_order")).confirmation_id,
        confirmed: true,
      });
      const stale = await preview();
      await call("add_to_cart", { dish_id });
      await expect(call("place_order", stale)).rejects.toThrow(/confirmation/);
      const expired = await preview();
      await Confirmation.updateOne(
        { userId: a._id, token: expired.confirmation_id },
        { expiresAt: new Date(0) },
      );
      await expect(call("place_order", expired)).rejects.toThrow(
        /confirmation/,
      );
      const proof = await preview();
      await expect(call("place_order", proof, b.id)).rejects.toThrow();
      const race = await Promise.allSettled([
        call("place_order", proof),
        call("place_order", proof),
      ]);
      expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await Order.countDocuments({ userId: a._id })).toBe(1);
      const order_id = (await Order.findOne({ userId: a._id }).orFail()).id;
      await expect(call("track_order", { order_id }, b.id)).rejects.toThrow();
      expect((await call("cancel_order", { order_id })).status).toBe(
        "CANCELLED",
      );
      await call("add_to_cart", { dish_id, quantity: 50 });
      const second = await call("place_order", await preview());
      expect(second.second).toBe(true);
      const placed = await call("place_order", {
        confirmation_id: second.confirmation_id,
        confirmed: true,
      });
      vi.mocked(Date.now).mockReturnValue(now + 100000000);
      expect(
        (await call("track_order", { order_id: placed.order_id })).status,
      ).toBe("DELIVERED");
      await expect(
        call("cancel_order", { order_id: placed.order_id }),
      ).rejects.toThrow(/closed/);
    } catch (e) {
      throw Error(
        e instanceof Error && /^(AssertionError|CommerceError)/.test(e.name)
          ? e.message
          : "Atlas check failed at " + (e as Error).name,
      );
    } finally {
      vi.restoreAllMocks();
      await mongoose.disconnect();
    }
  },
  90000,
);
