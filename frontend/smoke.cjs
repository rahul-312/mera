const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
    p.setDefaultTimeout(40000);
    p.on("pageerror", (e) => console.log(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url());
    });
    await p.goto("http://localhost:3000");
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const { products, intro, demo } = await (
      await p.request.get("http://localhost:3000/api/catalog/")
    ).json();
    if (intro) await click("Skip");
    await p.setViewportSize({ width: 390, height: 844 });
    if (!products.length) {
      await p.getByText("Our first collection is coming soon.").waitFor();
      await click("Workwear");
      await p.getByText("Our first collection is coming soon.").waitFor();
      console.log("Empty catalogue passed");
      return;
    }
    if (!demo) throw Error("Checkout smoke test requires local demo mode");
    await click("Workwear");
    await click("Filters");
    await click("S");
    await click("Apply");
    await click("Wishlist product");
    await p.locator("article a").first().click();
    await click("S");
    await click("Add to cart");
    await click("Shopping bag");
    await click("Checkout");
    await click("Continue to address");
    for (const [name, value] of Object.entries({
      name: "Demo",
      email: "test@example.com",
      phone: "9999999999",
      street: "Sample Road",
      state: "Goa",
      city: "Panaji",
      pin: "403001",
    }))
      await p.locator("input[name=" + name + "]").fill(value);
    await click("Continue to payment");
    await click("Place test order");
    await p.getByText("Order confirmed", { exact: true }).waitFor();
    console.log("Test order passed");
  } finally {
    await b.close();
  }
})();
