const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => console.log(e.message));
    await p.route("**/api/**", async (route) => {
      const url = new URL(route.request().url());
      const res = await route.fetch({
        url: process.env.TEST_API + url.pathname.replace(/\/?$/, "/"),
      });
      if (res.status() >= 400)
        console.log(
          res.status(),
          url.pathname,
          (await res.text()).slice(0, 200),
        );
      await route.fulfill({ response: res });
    });
    await p.goto("http://localhost:3000/dashboard", { timeout: 60000 });
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const fill = (name, v) => p.locator('form [name="' + name + '"]').fill(v);
    await p.locator("form").waitFor();
    await p.screenshot({ path: "../studio-login.jpg" });
    await fill("username", "owner");
    await fill("password", process.env.TEST_PASS);
    await click("Sign in");
    await p.getByText("Sales overview").waitFor();
    await p.screenshot({ path: "../studio-test.jpg" });
    for (const height of [768, 720, 640, 540]) {
      await p.setViewportSize({ width: 1200, height });
      const clipped = await p.locator(".dside").evaluate((side) => {
        const box = side.getBoundingClientRect();
        const menu = side.querySelector(".dlinks");
        const last = side
          .querySelector(".daccount button")
          .getBoundingClientRect();
        return (
          last.bottom > box.bottom ||
          last.top < box.top ||
          (innerHeight >= 640 && menu.scrollHeight > menu.clientHeight + 1)
        );
      });
      if (clipped) throw Error("Clipped sidebar at " + height);
      if (height === 768)
        await p.locator(".dside").screenshot({ path: "../sidebar.png" });
    }
    await p.setViewportSize({ width: 1400, height: 900 });
    await click("Products");
    await click("Add product");
    for (const [key, v] of Object.entries({
      name: "Test shirt",
      material: "Cotton",
      description: "Test item",
      color: "Ivory",
      price: "780",
      cost: "240",
    }))
      await fill(key, v);
    await click("Save changes");
    await click("Add size");
    await fill("size", "S");
    await fill("sku", "TEST-S");
    await fill("stock", "4");
    await click("Save changes");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    await p.locator(".dside button").filter({ hasText: "Inventory" }).click();
    await click("Adjust");
    await p.getByRole("dialog").waitFor();
    await p.screenshot({ path: "../studio-adjust.jpg" });
    await fill("delta", "3");
    await fill("reason", "Restock");
    await click("Save changes");
    await p.getByRole("cell", { name: "7", exact: true }).waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    if (await p.evaluate(() => document.documentElement.scrollWidth > 390))
      throw Error("mobile overflow");
    await click("Menu");
    await p.screenshot({ path: "../studio-mobile.jpg" });
    await click("History");
    await p.getByText("Restock").waitFor();
    await click("Menu");
    await click("Sign out");
    await p.getByText("Sign in to manage MeRa.").waitFor();
    console.log(
      "Staff session, catalogue, stock, mobile history and logout passed",
    );
  } finally {
    await browser.close();
  }
})();
