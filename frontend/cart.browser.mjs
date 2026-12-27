import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(12000);
  const base = process.env.TEST_UI || "http://localhost:5173";
  const api = process.env.TEST_API || "http://localhost:3000";
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(api))
    throw Error("local only");
  const profile = {
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
    budget: 5000,
  };
  const auth = await p.request.post(api + "/api/eval/token", { data: profile });
  assert.equal(auth.status(), 201);
  const { token } = await auth.json();
  await p.addInitScript((t) => sessionStorage.setItem("jwt", t), token);
  if (process.env.TEST_API)
    await p.route("**/api/**", (route) =>
      route.continue({ url: route.request().url().replace(base, api) }),
    );
  await p.goto(base);
  await p.getByText("Browse open menus").click();
  await p.waitForSelector(".menu");
  const menus = p.locator(".menu");
  const button = (r, i) =>
    menus.nth(r).getByRole("button", { name: "Add", exact: true }).nth(i);
  async function edit(b) {
    const wait = p.waitForResponse((r) =>
      r.url().match(/\/(add_to_cart|replace_cart)$/),
    );
    await b.click();
    const response = await wait;
    const data = await response.json();
    console.log(
      response.request().postDataJSON(),
      response.status(),
      data.error || [
        data.restaurantId,
        data.items.map((i) => [i.dishId, i.quantity]),
        data.version,
      ],
    );
    await p.waitForFunction(
      () => !document.querySelector(".menu button").disabled,
    );
    return { ...data, dish_id: response.request().postDataJSON().dish_id };
  }
  const first = await edit(button(0, 0));
  assert.equal(first.items.length, 1);
  const two = await edit(p.getByLabel("Increase").first());
  assert.equal(two.items[0].quantity, 2);
  const same = await edit(button(0, 1));
  assert.equal(same.items.length, 2);
  console.log(
    "cart before conflict",
    await p.locator("aside .line").allTextContents(),
  );
  const conflict = await edit(button(1, 0));
  {
    assert.equal(conflict.code, "MIXED_RESTAURANT");
    const dialog = p.getByRole("dialog");
    assert.equal(await dialog.locator("h2").innerText(),"Start a new cart?");
    await dialog.getByText("Keep my cart").click();
    const view = async () =>
      await (
        await p.request.post(api + "/api/commerce/view_cart", {
          headers: { Authorization: "Bearer " + token },
          data: {},
        })
      ).json();
    assert.deepEqual((await view()).items, same.items);
    const headers = { Authorization: "Bearer " + token };
    const old = {
      confirmed: true,
      dish_id: conflict.dish_id,
      version: conflict.version,
    };
    await edit(p.getByLabel("Increase").first());
    const stale = await p.request.post(api + "/api/commerce/replace_cart", {
      headers,
      data: old,
    });
    assert.equal(stale.status(), 409);
    assert.match((await stale.json()).error, /cart changed/i);
    const changed = await view();
    assert.equal(changed.items[0].quantity, 3);
    const candidates = (
      await (
        await p.request.post(api + "/api/commerce/search_restaurants", {
          headers,
          data: {},
        })
      ).json()
    ).flatMap((r) => r.dishes);
    const dish = candidates.find((d) => d.id === old.dish_id);
    const forbidden = await (
      await p.request.post(api + "/api/eval/token", {
        data: { ...profile, diet: "nonveg", allergens: [] },
      })
    ).json();
    const all = (
      await (
        await p.request.post(api + "/api/commerce/search_restaurants", {
          headers: { Authorization: "Bearer " + forbidden.token },
          data: {},
        })
      ).json()
    ).flatMap((r) => r.dishes);
    const consider = async (d, reason) => {
      const result = await p.request.post(api + "/api/commerce/replace_cart", {
        headers,
        data: { ...old, version: changed.version, dish_id: d.id },
      });
      assert.equal(result.status(), 409);
      const { error } = await result.json();
      assert.match(error, reason);
      console.log(error);
    };
    await consider(
      all.find(
        (d) => d.veg_type === "nonveg" && !d.allergens.includes("peanut"),
      ),
      /diet/,
    );
    await consider(
      all.find((d) => d.allergens.includes("peanut")),
      /peanut/,
    );
    await p.request.patch(api + "/api/profile", {
      headers,
      data: { budget: 1 },
    });
    await consider(dish, /Budget exceeded/);
    await p.request.patch(api + "/api/profile", {
      headers,
      data: { budget: 5000 },
    });
    assert.deepEqual((await view()).items, changed.items);
    await edit(button(1, 0));
    const replaced = await edit(dialog.getByText("Replace cart"));
    assert.equal(replaced.items.length, 1);
    assert.notEqual(replaced.restaurantId, same.restaurantId);
    await p.reload();
    await p
      .locator("aside .line")
      .filter({ hasText: replaced.items[0].name })
      .first()
      .waitFor();
    console.log("persisted after reload");
  }
} finally {
  await browser.close();
}
