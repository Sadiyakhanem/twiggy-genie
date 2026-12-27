import test from "node:test";
import assert from "node:assert/strict";
import { approve } from "./approval.mjs";
const p = {
  version: 1,
  confirmation_id: "first",
  expiresAt: new Date(Date.now() + 60000).toISOString(),
};
test("bind displayed challenge to current cart", () => {
  assert.equal(approve(p, p, p).confirmation_id, "first");
  for (const args of [
    [null, p, p],
    [p, p, "yes"],
    [p, { version: 2 }, p],
    [p, p, p, Date.parse(p.expiresAt)],
    [{ ...p, confirmation_id: "second" }, p, p],
  ])
    assert.throws(() => approve(...args));
});
