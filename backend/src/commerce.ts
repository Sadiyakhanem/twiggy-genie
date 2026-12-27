import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { User, Restaurant, Dish, Cart, Confirmation, Order } from "./models.js";
import { allergenSchema } from "./validation.js";

export const secondApprovalPaise = 200000;
export class CommerceError extends Error {}
export class RestaurantConflict extends CommerceError {
  constructor(
    readonly version: number,
    readonly current: string,
    readonly incoming: string,
    readonly dish: string,
    readonly count: number,
  ) {
    super(
      "Your cart contains items from " +
        current +
        ". Only one restaurant is allowed per order. Review your cart before switching to " +
        incoming +
        ".",
    );
  }
}
function requireRule(value: unknown, message: string): asserts value {
  if (!value) throw new CommerceError(message);
}
type Profile = InstanceType<typeof User>;
type Food = InstanceType<typeof Dish>;
type Shop = InstanceType<typeof Restaurant>;
export function open(shop: Shop, now = Date.now()) {
  const [start, end] = String(shop.open_hours)
    .split("-")
    .map((time) => {
      const [h, m] = time.split(":").map(Number);
      return h * 60 + m;
    });
  const minute = (Math.floor(now / 60000) + 330) % 1440;
  return (
    shop.is_open === true &&
    (start > end
      ? minute >= start || minute < end
      : minute >= start && minute < end)
  );
}
export function allowed(user: Profile, d: Food) {
  if (
    !Array.isArray(d.allergens) ||
    d.allergens.some((a) => user.allergens.includes(a))
  )
    return false;
  switch (user.diet) {
    case "jain":
      return d.veg_type === "veg" && d.jain_friendly === true;
    case "veg":
      return d.veg_type === "veg";
    case "eggetarian":
      return d.veg_type === "egg" || d.veg_type === "veg";
    case "nonveg":
      return ["egg", "veg", "nonveg"].includes(d.veg_type!);
    default:
      return false;
  }
}
// Cache the arithmetic mean of seeded restaurant points for the process lifetime.
const centers = new Map<string, { lat: number; lng: number }>();
async function destination(u: Profile) {
  if (u.lat != null && u.lng != null) return u;
  if (!centers.has(u.city)) {
    const [point] = await Restaurant.aggregate([
      {
        $match: {
          city: u.city,
          lat: { $type: "number" },
          lng: { $type: "number" },
        },
      },
      { $group: { _id: null, lat: { $avg: "$lat" }, lng: { $avg: "$lng" } } },
    ]);
    if (point) centers.set(u.city, point);
  }
  return centers.get(u.city) ?? u;
}
function eta(u: Pick<Profile, "lat" | "lng">, r: Shop, prep: number) {
  if (u.lat == null || u.lng == null || r.lat == null || r.lng == null)
    return null;
  const rad = Math.PI / 180;
  const a =
    Math.sin(((u.lat - r.lat) * rad) / 2) ** 2 +
    Math.cos(u.lat * rad) *
      Math.cos(r.lat * rad) *
      Math.sin(((u.lng - r.lng) * rad) / 2) ** 2;
  return (
    prep +
    Math.ceil((2 * 6371 * Math.asin(Math.sqrt(Math.min(1, a))) * 60) / 20)
  );
}
const filters = z
  .object({
    query: z.string().trim().default(""),
    cuisine: z.string().optional(),
    veg: z.boolean().optional(),
    maxPricePaise: z.int().nonnegative().optional(),
    minRating: z.number().min(0).max(5).default(0),
    maxEtaMinutes: z.int().nonnegative().optional(),
    minSpice: z.int().min(0).max(5).default(0),
    allergens: z.array(allergenSchema).default([]),
  })
  .strict();
// Extract supported label constraints instead of looking for those words in dish names.
// Unknown words stay in the query. Never infer gluten status from the cuisine.
export function menuFilter(input: z.infer<typeof filters>) {
  const options = { ...input, allergens: [...input.allergens] };

  let jain = false;
  const keywords = (text: string) => {
    if (/\bjain\b/i.test(text)) jain = true;
    if (
      /\bgluten[ -]?free\b/i.test(text) &&
      !options.allergens.includes("gluten")
    )
      options.allergens.push("gluten");
    return text
      .replace(/\bjain(?: food)?\b|\bgluten[ -]?free\b/gi, " ")
      .replace(/[,\s]+/g, " ")
      .trim();
  };
  options.query = keywords(input.query);
  if (input.cuisine) options.cuisine = keywords(input.cuisine) || undefined;
  return { options, jain };
}
async function catalog(u: Profile, raw: z.infer<typeof filters>, id?: string) {
  const { options: f, jain } = menuFilter(raw);
  const shops = await Restaurant.find({
    city: u.city,
    is_open: true,
    ...(id ? { id } : {}),
  }).select("-description");
  const target = await destination(u);
  const result = [];
  const eligible = shops.filter(
    (r) =>
      open(r) &&
      r.rating! >= f.minRating &&
      (!f.cuisine || r.cuisine?.toLowerCase() === f.cuisine.toLowerCase()),
  );
  const menu = await Dish.find({
    restaurant_id: { $in: eligible.map((shop) => shop.id) },
  });
  for (const r of eligible) {
    const dishes = [];
    for (const d of menu) {
      if (d.restaurant_id !== r.id) continue;
      const minutes = eta(target, r, d.prep_minutes!);
      if (
        !allowed(u, d) ||
        (jain && (d.veg_type !== "veg" || d.jain_friendly !== true)) ||
        d.allergens.some((a) => f.allergens.some((x) => x === a)) ||
        (f.veg && d.veg_type !== "veg") ||
        d.pricePaise >
          Math.min(u.budgetPaise ?? Infinity, f.maxPricePaise ?? Infinity) ||
        d.spice_level! < f.minSpice ||
        (f.maxEtaMinutes != null &&
          (minutes == null || minutes > f.maxEtaMinutes)) ||
        ![r.name, r.cuisine, d.name]
          .join(" ")
          .toLowerCase()
          .includes(f.query.toLowerCase())
      )
        continue;
      dishes.push({
        id: d.id,
        name: d.name,
        pricePaise: d.pricePaise,
        etaMinutes: minutes,
        allergens: d.allergens,
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly,
        spice_level: d.spice_level,
        rating: d.rating,
      });
    }
    if (dishes.length)
      result.push({
        id: r.id,
        name: r.name,
        cuisine: r.cuisine,
        rating: r.rating,
        dishes,
      });
  }
  return result;
}
const edit = z
  .object({
    dish_id: z.string(),
    quantity: z.int().min(0).max(999).default(1),
    mode: z.enum(["add", "set", "swap"]).default("add"),
    replace_dish_id: z.string().optional(),
  })
  .strict();
// Browser-only explicit replacement. The MCP edit schema stays restricted to line edits.
export async function replaceCart(userId: string, body: unknown) {
  const input = z
    .object({
      dish_id: z.string().min(1),
      version: z.int().nonnegative(),
      confirmed: z.literal(true),
    })
    .strict()
    .parse(body);
  const user = await User.findById(userId).orFail();
  return checkout(
    user,
    edit.parse({ dish_id: input.dish_id }),
    false,
    undefined,
    input.version,
  );
}
const approval = z
  .object({ confirmation_id: z.uuid(), confirmed: z.literal(true) })
  .strict();
const empty = z.object({}).strict();
function seconds(key: string, fallback: number) {
  return (
    z.coerce
      .number()
      .int()
      .positive()
      .max(86400)
      .parse(process.env[key] ?? fallback) * 1000
  );
}
async function checkout(
  u: Profile,
  change?: z.infer<typeof edit>,
  preview = false,
  consent?: z.infer<typeof approval>,
  replaceVersion?: number,
) {
  const userId = u._id;
  await Cart.updateOne(
    { userId },
    { $setOnInsert: { userId } },
    { upsert: true },
  );
  return mongoose.connection.transaction(async (session) => {
    const profile = await User.findById(userId).session(session).orFail();
    const cart = await Cart.findOne({ userId }).session(session).orFail();
    const quantities = new Map(cart.items.map((i) => [i.dishId, i.quantity]));
    if (replaceVersion !== undefined) {
      requireRule(
        cart.version === replaceVersion && quantities.size > 0,
        "Your cart changed. Review it and try adding the dish again.",
      );
      quantities.clear();
    }
    if (change) {
      const { mode, dish_id, quantity, replace_dish_id } = change;
      if (mode === "swap")
        requireRule(
          replace_dish_id && quantities.delete(replace_dish_id),
          "Missing replacement target",
        );
      if (quantity === 0)
        requireRule(
          mode === "set" && quantities.delete(dish_id),
          "Invalid removal",
        );
      else
        quantities.set(
          dish_id,
          quantity + (mode === "set" ? 0 : (quantities.get(dish_id) ?? 0)),
        );
    }
    const dishes = await Dish.find({
      id: { $in: [...quantities.keys()] },
    }).session(session);
    requireRule(dishes.length === quantities.size, "Unavailable dish");
    // Identify the restaurant from the existing cart, independent of Mongo result order.
    const prior = dishes.find((d) =>
      cart.items.some((line) => line.dishId === d.id),
    );
    const restaurantId = prior?.restaurant_id ?? dishes[0]?.restaurant_id;
    const foreign = dishes.find((d) => d.restaurant_id !== restaurantId);
    if (foreign) {
      if (change?.mode === "add" && foreign.id === change.dish_id && prior) {
        const shops = await Restaurant.find({
          id: { $in: [restaurantId, foreign.restaurant_id] },
          city: profile.city,
        })
          .session(session)
          .select("name id");
        const source = shops.find((r) => r.id === restaurantId);
        const target = shops.find((r) => r.id === foreign.restaurant_id);
        requireRule(
          source && target,
          "This restaurant is outside your delivery city.",
        );
        throw new RestaurantConflict(
          cart.version,
          source.name,
          target.name,
          foreign.name!,
          cart.items.reduce((n, line) => n + line.quantity, 0),
        );
      }
      throw new CommerceError(
        "One restaurant per order. Remove the existing dishes before switching restaurants.",
      );
    }
    const shop = restaurantId
      ? await Restaurant.findOne({
          id: restaurantId,
          city: profile.city,
        }).session(session)
      : null;
    if (dishes.length)
      requireRule(shop && open(shop), "Restaurant unavailable");
    let totalPaise = 0;
    const items = dishes
      .map((d) => {
        const quantity = quantities.get(d.id)!;
        requireRule(quantity <= 999, "The maximum quantity is 999 per dish.");
        requireRule(
          Array.isArray(d.allergens),
          "Allergen information is unavailable for " + d.name + ".",
        );
        const excluded = d.allergens.filter((a) =>
          profile.allergens.includes(a),
        );
        requireRule(
          !excluded.length,
          d.name + " lists an excluded allergen: " + excluded.join(", ") + ".",
        );
        requireRule(
          allowed(profile, d),
          d.name + " does not meet your " + profile.diet + " diet.",
        );
        totalPaise += quantity * d.pricePaise;
        requireRule(
          Number.isSafeInteger(totalPaise) && totalPaise >= 0,
          "Invalid price",
        );
        return {
          dishId: d.id,
          quantity,
          unitPricePaise: d.pricePaise,
          name: d.name,
          allergens: d.allergens,
        };
      })
      .sort((a, b) => a.dishId.localeCompare(b.dishId));
    requireRule(
      totalPaise <= (profile.budgetPaise ?? Infinity),
      "Budget exceeded. Cart total INR " +
        totalPaise / 100 +
        " exceeds your limit of INR " +
        (profile.budgetPaise ?? 0) / 100 +
        ". Reduce the quantity or choose a cheaper item.",
    );
    if (change) {
      cart.items.splice(0, cart.items.length, ...items);
      cart.subtotalPaise = totalPaise;
      cart.version++;
      await cart.save({ session });
    }
    const target = await destination(profile);
    const summary = {
      items,
      restaurantId,
      totalPaise,
      version: cart.version,
      etaMinutes: shop
        ? eta(target, shop, Math.max(...dishes.map((d) => d.prep_minutes!)))
        : null,
    };
    if (!preview && !consent) return summary;
    requireRule(
      items.length && profile.address?.trim(),
      "Cart and delivery address required",
    );
    const snapshot = JSON.stringify([
      summary,
      profile.get("updatedAt"),
      profile.city,
      profile.diet,
      profile.allergens,
      profile.budgetPaise,
      profile.address,
      profile.lat,
      profile.lng,
    ]);
    const binding = {
      userId,
      cartId: cart._id,
      version: cart.version,
      totalPaise,
      snapshot,
    };
    let second = false;
    if (consent) {
      const proof = await Confirmation.findOneAndUpdate(
        {
          ...binding,
          token: consent.confirmation_id,
          confirmedAt: null,
          expiresAt: { $gt: new Date() },
        },
        { $set: { confirmedAt: new Date() } },
        { session },
      );
      requireRule(proof, "Expired, used or changed confirmation");
      if (totalPaise <= secondApprovalPaise || proof.second) {
        const order = await new Order({
          userId,
          items,
          createdAt: new Date(Date.now()),
          totalPaise,
          subtotalPaise: totalPaise,
          address: profile.address,
          confirmationId: proof._id,
          status: "PLACED",
          etaMinutes: summary.etaMinutes ?? undefined,
          stepMs: seconds("ORDER_STEP_SECONDS", 60),
          cutoffMs: seconds("CANCEL_SECONDS", 120),
        }).save({ session });
        cart.items.splice(0);
        cart.subtotalPaise = 0;
        cart.version++;
        await cart.save({ session });
        return { order_id: order!.id, status: "PLACED", totalPaise };
      }
      second = true;
    }
    const token = randomUUID();
    const expiresAt = new Date(Date.now() + seconds("CONFIRM_SECONDS", 300));
    await Confirmation.create([{ ...binding, token, expiresAt, second }], {
      session,
    });
    return {
      ...summary,
      address: profile.address,
      confirmation_id: token,
      expiresAt,
      second,
      requiresSecond: totalPaise > secondApprovalPaise,
    };
  });
}
export const stages = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
export function stage(age: number, step: number) {
  return stages[Math.min(4, Math.max(0, Math.floor(age / step)))];
}
async function lifecycle(u: Profile, id: string, cancel: boolean) {
  const filter = { _id: id, userId: u._id };
  while (true) {
    const order = await Order.findOne(filter);
    requireRule(order, "Order missing");
    const age = Date.now() - order.get("createdAt").getTime();
    const current = order.status;
    requireRule(
      stages.includes(current) || current === "CANCELLED",
      "Unsupported order state",
    );
    const next =
      current === "CANCELLED"
        ? current
        : (stages[
            Math.max(
              stages.indexOf(current),
              stages.indexOf(stage(age, order.stepMs!)),
            )
          ] ?? current);
    if (cancel)
      requireRule(
        ["PLACED", "ACCEPTED"].includes(next) && age < order.cutoffMs!,
        "Cancellation closed",
      );
    const status = cancel ? "CANCELLED" : next;
    if (
      status !== current &&
      !(await Order.findOneAndUpdate(
        { ...filter, status: current },
        { status },
        { runValidators: true },
      ))
    )
      continue;
    return {
      order_id: id,
      status,
      canCancel:
        ["PLACED", "ACCEPTED"].includes(status) && age < order.cutoffMs!,
      totalPaise: order.totalPaise,
      items: order.items,
      etaMinutes: order.etaMinutes,
    };
  }
}
const orderInput = z
  .object({ order_id: z.string().regex(/^[a-f\d]{24}$/i) })
  .strict();
export const inputs = {
  search_restaurants: filters,
  get_menu: filters.extend({ restaurant_id: z.string().min(1) }),
  add_to_cart: edit,
  view_cart: empty,
  preview_order: empty,
  place_order: approval,
  track_order: orderInput,
  cancel_order: orderInput,
};
type Operation = (u: Profile, input: unknown) => Promise<unknown>;
const operations: Record<string, Operation> = {
  search_restaurants: (u, x) => catalog(u, filters.parse(x)),
  get_menu: (u, x) => {
    const { restaurant_id, ...f } = inputs.get_menu.parse(x);
    return catalog(u, f, restaurant_id);
  },
  add_to_cart: (u, x) => checkout(u, edit.parse(x)),
  view_cart: (u, x) => {
    empty.parse(x);
    return checkout(u);
  },
  preview_order: (u, x) => {
    empty.parse(x);
    return checkout(u, undefined, true);
  },
  place_order: (u, x) => checkout(u, undefined, false, approval.parse(x)),
  track_order: (u, x) => lifecycle(u, orderInput.parse(x).order_id, false),
  cancel_order: (u, x) => lifecycle(u, orderInput.parse(x).order_id, true),
};
export const commerce = Object.fromEntries(
  Object.entries(operations).map(([name, run]) => [
    name,
    async (id: string, input: unknown) => {
      const user = await User.findById(id).orFail();
      return run(user, input);
    },
  ]),
);
