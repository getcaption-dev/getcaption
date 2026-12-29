import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";
test("strip forwarded OAuth parameters before rendering the studio", async ({ request, page }) => {
  const response = await request.get("/?code=demo-code&state=demo-state", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers().location).toBeUndefined();
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.text()).not.toMatch(/demo-code|demo-state|<script/);
  await page.goto("/?code=demo-code&state=demo-state");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Library" })).toBeVisible();
  expect((await request.get("/?checkout=return")).status()).toBe(200);
});
for (const width of [1440, 390, 768, 320]) {
  test("studio " + width, async ({ page, request }) => {
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: "test-results/studio-" + width + ".png",
      fullPage: true,
    });
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.getByText("Cloud Tumbler", { exact: true }).click();
    await expect(page.locator("#out0")).toHaveValue(/lavender/);
    await page.locator("#out0").fill("New copy");
    await page.locator(".tabs button").nth(1).click();
    await expect(page.locator("#out5")).toHaveValue(/Lavender/);
    await page.getByText("Save", { exact: true }).click();
    await page.reload();
    await page.locator("nav button").last().click();
    await page.locator(".entry button").first().click();
    await expect(page.locator("#out0")).toHaveValue("New copy");
    expect(await overflow()).toBeLessThanOrEqual(0);
    const file = page.waitForEvent("download");
    await page.getByText("TXT", { exact: true }).click();
    expect((await file).suggestedFilename()).toContain(".txt");
    await page.getByText("Pricing", { exact: true }).click();
    await expect(page.getByText(/Checkout is not open/)).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByText("Sign in", { exact: true }).first().click();
    await expect(page.getByText("Welcome to GetCaption")).toBeVisible();
    await page.keyboard.press("Escape");
    await page
      .locator('input[placeholder="e.g. Cloud Tumbler"]')
      .fill("하늘 세럼");
    await page.locator(".area textarea").fill("무향, 산뜻한 질감");
    await page.locator(".lang").selectOption("한국어");
    await page.getByText("Generate copy").click();
    await expect(page.locator("#out0")).toHaveValue(/하늘 세럼/);
    expect(errors).toEqual([]);
    for (const path of [
      "kit",
      "billing/checkout",
      "billing/webhook",
      "rephrase",
      "generate",
    ])
      expect((await request.post("/api/" + path, { data: {} })).status()).toBe(
        503,
      );
  });
}

test("offline preview and guide work without the network", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve("../GetCaption-Preview.html")).href);
  await page.getByText("Dew Drop Serum", { exact: true }).click();
  await expect(page.locator("#out0")).toHaveValue(/dropper/);
  await page.getByText("Seller guide").click();
  await expect(page.getByRole("heading").first()).toHaveText(/storefront/);
  expect(errors).toEqual([]);
});
test("preview catalog and sample export, copy to clipboard, undoable text edits", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByText("Pricing").click();
  const download = page.waitForEvent("download");
  await page.getByText("See sample output").click();
  expect((await download).suggestedFilename()).toBe("getcaption-preview.csv");
  await page.keyboard.press("Escape");
  await page.getByText("Jeju Matcha Latte", { exact: true }).click();
  await page.getByText("Copy all").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "[Social caption]",
  );
  await page.getByText("Save", { exact: true }).click();
  await page.getByRole("button", { name: "Library" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove saved set" }).click();
  await expect(page.getByText("No saved copy yet.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".toast")).toHaveCount(0);
  await page.locator(".output").screenshot({ path: "test-results/result.png" });
});
test("try three rows and inspect sales and sponsor links without sending mail", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Cloud Tumbler", { exact: true }).click();
  await page.getByText("Try CSV export").click();
  const data =
    "name,category,features,target,tone,language\n" +
    [1, 2, 3, 4]
      .map((i) => "Item" + i + ",Beauty,Water based,,Warm,English")
      .join("\n");
  await page.locator("input[type=file]").setInputFiles({
    name: "local.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(data),
  });
  const file = page.waitForEvent("download");
  await page.getByText("Export first 3 products").click();
  const csv = await (
    await import("node:fs/promises")
  ).readFile(await (await file).path(), "utf8");
  expect(csv).toContain("Item3");
  expect(csv).not.toContain("Item4");
  await expect(
    page.getByRole("link", { name: /Ask about Pro/ }),
  ).toHaveAttribute("href", /^mailto:getcaption\.service@gmail.com/);
  await page.goto("/guide");
  await expect(page.getByText(/Ask about sponsoring/)).toHaveAttribute(
    "href",
    /^mailto:getcaption\.service@gmail.com/,
  );
});

test("monthly and annual plans display consistent price and credit pack on mobile and desktop", async ({
  page,
}) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 940 });
    await page.goto("/");
    await page.getByText("Pricing").click();
    await expect(page.locator(".tier.business strong")).toHaveText("$29.99");
    await page.getByRole("button", { name: /Annual/ }).click();
    await expect(page.locator(".tier.business strong")).toHaveText("$287.90");
    await expect(page.locator(".tier.pro strong")).toHaveText("$95.90");
    await expect(page.locator(".pack")).toContainText("$4.99");
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBe(0);
    await page.screenshot({ path: "test-results/plans-" + width + ".png" });
  }
});
test("AdSense verification does not turn on advertising",async({page,request})=>{
  await page.goto("/")
  await expect(page.locator('meta[name="google-adsense-account"]')).toHaveAttribute('content','ca-pub-7188865346096419')
  const ads=await request.get('/ads.txt')
  expect((await ads.text()).trim()).toBe('google.com, pub-7188865346096419, DIRECT, f08c47fec0942fa0')
  await page.goto('/guide')
  await expect(page.locator('script[src*="googlesyndication"]')).toHaveCount(0)
})
