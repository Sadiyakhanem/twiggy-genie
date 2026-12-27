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

  assert((await menus.count()) > 1);
  const preview = await menus.first().locator(".line").count();
  assert(preview > 0 && preview <= 4);
  const response = p.waitForResponse((r) => r.url().endsWith("/get_menu"));
  await menus.first().getByText("View full menu").click();
  const dishes = (await (await response).json())[0].dishes;
  await menus.first().getByText("Show fewer dishes").waitFor();
  assert.equal(await menus.first().locator(".line").count(), dishes.length);
  assert(
    dishes.every(
      (d) => d.veg_type === "veg" && !d.allergens.includes("peanut"),
    ),
  );
  console.log("Preview and filtered menu", preview, dishes.length);
  await menus.first().getByText("Show fewer dishes").click();
  assert.equal(await menus.first().locator(".line").count(), preview);
  const send = async (text) => {
    await p.getByLabel("Message Genie").fill(text);
    const next = p.waitForResponse((r) => r.url().endsWith("/api/genie"));
    await p.getByRole("button", { name: "Send", exact: true }).click();
    const response = await next;
    assert(response.ok());
    return (await response.text()).trim().split("\n").map(JSON.parse);
  };
  for (const question of [
    "Tell me about black holes.",
    "Explain politics",
    "Write a Python script",
    "Who is Taylor Swift?",
  ]) {
    const data = await send(question);
    console.log(
      question,
      data.map((e) => Object.keys(e)),
    );
    assert.equal(data.length, 1);
    assert.match(data[0].text, /craving/);
  }
  console.log("Off-topic turns redirected with no traces");
  // A deterministic rendering fixture only. Never used as a model evaluation.
  if(process.env.LIVE_UX==="1"){
    p.setDefaultTimeout(55000);
    for (const question of ["Hi Genie!", "Can you suggest a high protein meal plan for tomorrow?", "Could you make breakfast lighter?"]){
      const events=await send(question);
      const answer=events.map(e=>e.text).join("");
      console.log(question,answer.slice(0,230),events.map(x=>x.trace||x.error).filter(Boolean));
      assert(answer.trim()&&!events.some(x=>x.error));
      assert(!events.some(x=>x.trace==="add_to_cart"));
    }
  }
  await p.route("**/api/genie", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          text: "**Picks**\n- First\n- Second\n\nA\nB\n\n<img src=x onerror=alert(1)> [click](javascript:alert(1))",
        }) + "\n",
    }),
  );
  await send("Format my meal list");
  const prose = p.locator(".prose").last();
  await prose.locator("strong").waitFor();
  assert.equal(await prose.locator("li").count(), 2);
  assert.equal(await prose.locator("br").count(), 1);
  assert.equal(await prose.locator("img,script,a").count(), 0);
  console.log("Formatting and HTML exclusion passed");
  await p.setViewportSize({ width: 390, height: 844 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
} finally {
  await browser.close();
}
