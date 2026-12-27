import express, {
  type ErrorRequestHandler,
  type RequestHandler,
} from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { getConfig } from "./config.js";
import { User } from "./models.js";
import {
  loginSchema,
  profileSchema,
  signupSchema,
  updateSchema,
} from "./validation.js";

const wrap =
  (fn: RequestHandler): RequestHandler =>
  (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);
const token = (id: string) =>
  jwt.sign({ sub: id }, getConfig().JWT_SECRET, { expiresIn: "24h" });
const auth: RequestHandler = wrap(async (req, res, next) => {
  const match = /^Bearer (.+)$/i.exec(req.header("authorization") || "");
  if (!match) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const payload = jwt.verify(match[1], getConfig().JWT_SECRET);
    if (
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      !mongoose.isValidObjectId(payload.sub)
    )
      throw Error();
    const user = await User.findById(payload.sub);
    if (!user) {
      res.status(401).json({ error: "Invalid token" });
      return;
    }
    res.locals.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
});
const publicProfile = (u: any) => ({
  id: u.id,
  email: u.email ?? null,
  diet: u.diet,
  allergens: u.allergens,
  city: u.city,
  budget: u.budgetPaise == null ? null : u.budgetPaise / 100,
  address: u.address ?? null,
  lat: u.lat ?? null,
  lng: u.lng ?? null,
});
import { mcp } from "./mcp.js";
export const app = express();
app.disable("x-powered-by");
let databaseConnection: Promise<typeof mongoose> | undefined;
if (process.env.VERCEL) {
  app.use(async (_req, res, next) => {
    try {
      if (mongoose.connection.readyState !== 1) {
        databaseConnection ??= mongoose
          .connect(getConfig().MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
          .catch((error: unknown) => {
            databaseConnection = undefined;
            throw error;
          });
        await databaseConnection;
      }
      next();
    } catch {
      res.status(503).json({ error: "Database unavailable" });
    }
  });
}
const origins = new Set(
  (process.env.FRONTEND_ORIGIN || "")
    .split(",")
    .filter(Boolean)
    .map((value) => new URL(value.trim()).origin),
);
if (process.env.NODE_ENV === "production" && !origins.size)
  throw Error("Set FRONTEND_ORIGIN");
app.use((req, res, next) => {
  const origin = req.header("origin");
  res.vary("Origin");
  if (origin) {
    if (
      !origins.has(origin) &&
      !(
        process.env.NODE_ENV !== "production" &&
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
      )
    ) {
      res.status(403).json({ error: "Origin not allowed" });
      return;
    }
    res.set({
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS,DELETE",
      "Access-Control-Allow-Headers":
        "Authorization, Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id, Last-Event-ID",
      "Access-Control-Expose-Headers": "MCP-Session-Id, WWW-Authenticate",
    });
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
  }
  next();
});
app.all("/mcp", auth, express.json({ limit: "32kb" }), wrap(mcp));
app.use(express.json({ limit: "32kb" }));
app.get("/api/health", (_req, res) =>
  res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
    status: mongoose.connection.readyState === 1 ? "ok" : "unavailable",
    database:
      mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  }),
);
app.post(
  "/api/auth/signup",
  wrap(async (req, res) => {
    const input = signupSchema.parse(req.body);
    const email = input.email.toLowerCase();
    if (await User.exists({ email })) {
      res.status(409).json({ error: "Email already registered" });
      return;
    }
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await User.create({
      email,
      passwordHash,
      diet: input.diet,
      allergens: input.allergens,
      city: input.city,
      budgetPaise: input.budget == null ? undefined : input.budget * 100,
      address: input.address,
      lat: input.lat,
      lng: input.lng,
    });
    res
      .status(201)
      .json({ token: token(user.id), profile: publicProfile(user) });
  }),
);
app.post(
  "/api/auth/login",
  wrap(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await User.findOne({
      email: input.email.toLowerCase(),
    }).select("+passwordHash");
    if (
      !user ||
      !user.passwordHash ||
      !(await bcrypt.compare(input.password, user.passwordHash))
    ) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }
    res.json({ token: token(user.id) });
  }),
);
app.get("/api/profile", auth, (_req, res) =>
  res.json(publicProfile(res.locals.user)),
);
app.patch(
  "/api/profile",
  auth,
  wrap(async (req, res) => {
    const input = updateSchema.parse(req.body);
    const update: any = { ...input };
    delete update.budget;
    if (input.budget !== undefined) update.budgetPaise = input.budget * 100;
    const user = await User.findByIdAndUpdate(
      res.locals.user.id,
      { $set: update },
      { returnDocument: "after", runValidators: true },
    );
    res.json(publicProfile(user));
  }),
);
app.post(
  "/api/eval/token",
  wrap(async (req, res) => {
    const input = profileSchema.parse(req.body);
    const user = await User.create({
      diet: input.diet,
      allergens: input.allergens,
      city: input.city,
      budgetPaise: input.budget == null ? undefined : input.budget * 100,
      isEval: true,
    });
    res.status(201).json({ token: token(user.id) });
  }),
);
import {
  commerce,
  CommerceError,
  RestaurantConflict,
  replaceCart,
} from "./commerce.js";
app.post(
  "/api/commerce/replace_cart",
  auth,
  wrap(async (req, res) => {
    res.json(await replaceCart(res.locals.user.id, req.body));
  }),
);
for (const [name, handler] of Object.entries(commerce)) {
  app.post(
    "/api/commerce/" + name,
    auth,
    wrap(async (req, res) => {
      res.json(await handler(res.locals.user.id, req.body));
    }),
  );
}
import { chat } from "./genie.js";
app.post("/api/genie", auth, wrap(chat));
const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof RestaurantConflict) {
    res
      .status(409)
      .json({
        code: "MIXED_RESTAURANT",
        error: err.message,
        version: err.version,
        current: err.current,
        incoming: err.incoming,
        dish: err.dish,
        count: err.count,
      });
    return;
  }
  if (err instanceof CommerceError) {
    res.status(409).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Validation failed",
      issues: err.issues.map((x) => ({ path: x.path, message: x.message })),
    });
    return;
  }
  if (err?.code === 11000) {
    res.status(409).json({ error: "Duplicate value" });
    return;
  }
  console.error(err.name);
  res.status(500).json({ error: "Internal server error" });
};
app.use(errors);
export default app;
