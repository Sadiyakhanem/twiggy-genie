import mongoose, { Schema } from "mongoose";

const opts = { timestamps: true };
const location = {
  address: { type: String },
  lat: { type: Number, min: -90, max: 90 },
  lng: { type: Number, min: -180, max: 180 },
};
const profile = {
  diet: {
    type: String,
    enum: ["veg", "jain", "eggetarian", "nonveg"],
    required: true,
  },
  allergens: { type: [String], default: [] },
  city: {
    type: String,
    enum: ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"],
    required: true,
  },
  budgetPaise: { type: Number, min: 0 },
};
const userSchema = new Schema(
  {
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, select: false },
    ...profile,
    ...location,
    isEval: { type: Boolean, default: false },
  },
  opts,
);
const restaurantSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    city: { type: String, required: true },
    cuisine: String,
    description: String,
    lat: Number,
    lng: Number,
    rating: Number,
    open_hours: String,
    is_open: Boolean,
    price_band: Number,
  },
  opts,
);
restaurantSchema.index({ city: 1, is_open: 1 });
const dishSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    restaurant_id: { type: String, required: true, ref: "Restaurant" },
    name: String,
    veg_type: { type: String, enum: ["veg", "egg", "nonveg"] },
    jain_friendly: Boolean,
    spice_level: { type: Number, min: 0, max: 5 },
    allergens: [String],
    pricePaise: { type: Number, required: true, min: 0 },
    prep_minutes: Number,
    rating: Number,
  },
  opts,
);
dishSchema.index({ restaurant_id: 1 });
dishSchema.index({ veg_type: 1, allergens: 1, pricePaise: 1 });
const item = new Schema(
  {
    dishId: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPricePaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);
const cartSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    version: { type: Number, default: 0 },
    items: { type: [item], default: [] },
    subtotalPaise: { type: Number, default: 0, min: 0 },
  },
  opts,
);
const orderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    items: { type: [item], required: true },
    subtotalPaise: { type: Number, required: true, min: 0 },
    chargesPaise: { type: Number, required: true, default: 0, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: [
        "pending",
        "placed",
        "cancelled",
        "PLACED",
        "ACCEPTED",
        "PREPARING",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED",
      ],
      default: "PLACED",
    },
    address: { type: String, required: true },
    etaMinutes: Number,
    stepMs: Number,
    cutoffMs: Number,
    confirmationId: { type: Schema.Types.ObjectId, ref: "Confirmation" },
  },
  opts,
);
orderSchema.index({ userId: 1, createdAt: -1 });
const confirmationSchema = new Schema(
  {
    token: String,
    version: Number,
    snapshot: String,
    second: Boolean,
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    cartId: { type: Schema.Types.ObjectId, ref: "Cart" },
    totalPaise: { type: Number, required: true, min: 0 },
    confirmedAt: Date,
    expiresAt: { type: Date, required: true },
  },
  opts,
);
confirmationSchema.index({ userId: 1, createdAt: -1 });
confirmationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const message = new Schema(
  {
    role: { type: String, enum: ["user", "assistant", "tool"], required: true },
    text: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);
const conversationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    messages: { type: [message], default: [] },
  },
  opts,
);
conversationSchema.index({ userId: 1, updatedAt: -1 });
export const User = mongoose.model("User", userSchema);
export const Restaurant = mongoose.model("Restaurant", restaurantSchema);
export const Dish = mongoose.model("Dish", dishSchema);
export const Cart = mongoose.model("Cart", cartSchema);
export const Order = mongoose.model("Order", orderSchema);
export const Confirmation = mongoose.model("Confirmation", confirmationSchema);
export const Conversation = mongoose.model("Conversation", conversationSchema);
