import { build } from "esbuild";
test("level tumbler foot stays symmetric with either light direction", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      contents: `
import {cutout,tumblerTilt} from "./lib/product-shot.mjs";
import {orient} from "./lib/surface.mjs";
import {relitSubject} from "./lib/scene-light.mjs";
window.measure=async src=>{
const image=new Image();image.src=src;await image.decode();
const product=orient(cutout({image,sx:480,sw:480,sh:480},1,"Auto",12,[]),-tumblerTilt);
return [-1,1].map(side=>{
const {image,sw:w,sh:h}=relitSubject(product,document.createElement("canvas"),side,65,100);
const data=image.getContext("2d").getImageData(0,0,w,h).data;
const floor=x=>{let y=h-1;while(y>=0&&data[4*(y*w+x)+3]<128)y--;return y};
const center=(w-1)/2;
let error=0;
for(let x=Math.round(w*.13);x<center;x++){
const a=floor(x),b=floor(w-1-x);
if(Math.min(a,b)<h*.93)throw Error("Missing base");
error=Math.max(error,Math.abs(a-b));
}
return error;
});
}`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const errors = await page.evaluate(
    (src) => window.measure(src),
    "data:image/webp;base64," +
      (await readFile("public/products.webp")).toString("base64"),
  );
  for (const delta of errors) expect(delta).toBeLessThanOrEqual(2);
});
test("translated tools publish reciprocal links and update locally", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const sitemap = await readFile("public/sitemap.xml", "utf8");
  for (const slug of [
    "product-description-generator",
    "product-title-generator",
    "hashtag-generator",
  ]) {
    for (const lang of ["en", "ko", "ja", "de", "fr", "es"]) {
      const path = (lang === "en" ? "" : "/" + lang) + "/" + slug;
      expect(sitemap).toContain(
        "<loc>https://www.getcaption.ai" + path + "</loc>",
      );
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
        "href",
        "https://www.getcaption.ai" + path,
      );
      await expect(page.locator("link[hreflang]")).toHaveCount(7);
      if (lang === "en") continue;
      await page.locator(".sellerForm input").first().fill("Moon");
      await expect(page.locator(".sellerLine p").first()).toContainText("Moon");
      if (slug === "hashtag-generator") {
        await page.locator(".tagSet button").first().click();
        await expect(page.locator(".tagSet button").first()).toHaveAttribute(
          "aria-pressed",
          "false",
        );
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        path,
      ).toBeLessThanOrEqual(320);
    }
  }
});
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import Papa from "papaparse";
import { channelCsv } from "../lib/csv.mjs";
import { unzipSync } from "fflate";
import { formats } from "../lib/product-shot.mjs";
import { directory } from "../lib/tool-directory.mjs";
test("seller tools expose unique examples, links and live controls", async ({
  page,
  request,
}) => {
  test.setTimeout(60000);
  const map = await (await request.get("/sitemap.xml")).text();
  const titles = new Set(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator(".sellerLinks a")).toHaveCount(10);
  for (const [slug, title] of Object.entries(directory)) {
    const canonical = "https://www.getcaption.ai/" + slug;
    expect(map).toContain("<loc>" + canonical + "</loc>");
    await page.setViewportSize({ width: 320, height: 850 });
    const response = await page.goto("/" + slug);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("<h1>" + title + "</h1>");
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
      "href",
      canonical,
    );
    await expect(page.locator(".sellerLinks a")).toHaveCount(9);
    titles.add(await page.title());
    if (slug.includes("photo") || slug.includes("background")) {
      await expect(page.getByLabel("Export preview")).toBeVisible();
      await expect(page.getByLabel("Scene reflection")).toHaveValue("0");
    } else {
      await page.getByLabel("Product name").fill("Blue Bottle");
      await expect(page.locator(".sellerResult")).toContainText(
        slug === "hashtag-generator" ? "#BlueBottle" : "Blue Bottle",
      );
      if (slug === "hashtag-generator") {
        await page.getByRole("button", { name: "#BlueBottle" }).click();
        await expect(page.locator(".sellerResult p")).not.toContainText(
          "#BlueBottle",
        );
      }
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      slug,
    ).toBeLessThanOrEqual(320);
  }
  expect(titles.size).toBe(10);
  expect(errors).toEqual([]);
  await page.goto("/shopify-description-generator");
  await page.getByLabel("Product name").fill("Test product");
  await page.getByRole("button", { name: "Continue in AI studio" }).click();
  await expect(page.getByLabel("Product name *")).toHaveValue("Test product");
  expect(page.url()).not.toContain("Test");
  await page.goto("/#photos");
  await expect(
    page.getByRole("region", { name: "Product photo studio" }),
  ).toBeVisible();
});
test("photography page checks membership and requires consent before a reshoot", async ({
  page,
}) => {
  await page.route("**/api/auth/session", (r) =>
    r.fulfill({
      json: { user: { id: "test" }, expires: "2099-01-01T00:00:00Z" },
    }),
  );
  await page.route("**/api/billing/access", (r) =>
    r.fulfill({ json: { plan: "pro" } }),
  );
  const sent = [];
  await page.route("**/api/scene", (r) => {
    const body = r.request().postDataJSON();
    sent.push([body.scene, body.pixels?.length]);
    return r.fulfill({ status: 503, json: { error: "Mock offline" } });
  });
  await page.goto("/ai-product-photography");
  await expect(page.getByLabel("Export preview")).toBeVisible();
  const generate = page.getByRole("button", {
    name: "Generate image · 5 credits",
  });
  await expect(generate).toBeDisabled();
  expect(sent).toEqual([]);
  await page.getByLabel(/I agree to this request/).check();
  await generate.click();
  await expect(page.getByText("Mock offline")).toBeVisible();
  expect(sent).toEqual([["studio", 768 * 768 * 4]]);
});
test("legacy About results point directly to the English homepage", async ({
  request,
  baseURL,
}) => {
  for (const path of ["/about", "/about?utm_source=google"]) {
    const result = await request.get(path, { maxRedirects: 0 });
    expect(result.status()).toBe(308);
    const target = new URL(result.headers().location, baseURL);
    expect(target.href).toBe(
      new URL(path.replace("/about", "/"), baseURL).href,
    );
  }
  const home = await request.get("/about/");
  expect(home.status()).toBe(200);
  expect(home.url()).toBe(new URL("/", baseURL).href);
  const map = await (await request.get("/sitemap.xml")).text();
  expect(map).not.toContain("getcaption.ai/about");
  expect(map).toContain("<loc>https://www.getcaption.ai/</loc>");
});
test("search metadata and favicon are available without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  try {
    await page.goto("/");
    await expect(page).toHaveTitle(
      "GetCaption – AI Product Descriptions, Ad Copy & Photos",
    );
    const meta = page.locator('meta[name="description"]');
    await expect(meta).toHaveAttribute(
      "content",
      /Shopify, Etsy and Instagram/,
    );
    const data = JSON.parse(
      await page.locator('script[type="application/ld+json"]').textContent(),
    );
    expect(data.name).toBe("GetCaption");
    expect(data.url).toBe("https://www.getcaption.ai/");
    expect(data.description).toBe(await meta.getAttribute("content"));
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      data.url,
    );
    const icon = await page.request.get(
      await page.locator('link[rel="icon"]').getAttribute("href"),
    );
    expect(icon.headers()["content-type"]).toMatch(/image\/png/);
    const png = await icon.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([192, 192]);
  } finally {
    await page.close();
  }
});
test("scene preview keeps backdrops local and requires separate consent for each AI request", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.route("**/api/auth/session", (r) =>
    r.fulfill({
      json: { user: { id: "test" }, expires: "2099-01-01T00:00:00Z" },
    }),
  );
  await page.route("**/api/checkUsage", (r) =>
    r.fulfill({ json: { plan: "pro", credits: 0, remaining: 450 } }),
  );
  await page.route("**/?scene-test", async (r) => {
    const res = await r.fetch();
    await r.fulfill({
      response: res,
      body: (await res.text())
        .replace('"ai":false', '"ai":true')
        .replace('"auth":false', '"auth":true')
        .replace('"images":false', '"images":true'),
    });
  });
  const sent = [];
  await page.goto("/?scene-test");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Photo studio");
  await page.locator(".sceneBox summary").click();
  const preview = page.getByLabel("Scene preview");
  const jpg = await page
    .locator(".shotFrame canvas")
    .evaluate((el) => el.toDataURL("image/jpeg").split(",")[1]);
  await page.route("**/api/scene", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({ json: { captions: jpg } });
  });
  await page
    .getByLabel(/Use your own background/)
    .setInputFiles("public/products.webp");
  await expect(preview).toBeVisible();
  expect(sent).toHaveLength(0);
  const generate = page.getByRole("button", {
    name: "Generate image · 5 credits",
  });
  await expect(generate).toBeDisabled();
  await page.getByLabel(/I agree to this request/).check();
  await generate.click();
  await expect(page.locator(".sceneBox fieldset")).toBeEnabled();
  expect(sent).toEqual([{ scene: "cafe" }]);
  await page.getByLabel(/AI photography · Pro/).selectOption("studio");
  await expect(generate).toBeDisabled();
  const ref = page.getByLabel("Reshoot reference");
  await expect(ref).toBeVisible();
  await expect(ref).toHaveAttribute("width", "768");
  await page.getByLabel(/I agree to this request/).check();
  await page.getByLabel("Reduce original lighting").fill("75");
  await expect(generate).toBeDisabled();
  expect(sent).toHaveLength(1);
  await page.getByLabel(/I agree to this request/).check();
  await generate.click();
  await expect(page.locator(".sceneBox fieldset")).toBeEnabled();
  await expect(preview).toBeVisible();
  expect(sent[1].pixels.length).toBe(768 * 768 * 4);
  const rgb = Buffer.from(sent[1].pixels, "base64");
  expect([...rgb.subarray(0, 3)]).toEqual([237, 237, 237]);
  const same = await ref.evaluate((el) => {
    const p = el.getContext("2d").getImageData(0, 0, 768, 768).data;
    let value = 0;
    for (let i = 0; i < p.length; i++)
      if (i % 4 !== 3) value = (Math.imul(value, 31) + p[i]) | 0;
    return value;
  });
  expect(rgb.reduce((v, x) => (Math.imul(v, 31) + x) | 0, 0)).toBe(same);
  await page.getByLabel(/AI photography · Pro/).selectOption("violet");
  await expect(generate).toBeDisabled();
  await page.getByLabel(/I agree to this request/).check();
  await generate.click();
  await expect(page.locator(".sceneBox fieldset")).toBeEnabled();
  expect(sent[2].scene).toBe("violet");
  expect(sent[2].pixels.length).toBe(768 * 768 * 4);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  const download = page.waitForEvent("download");
  await click("Save scene JPG");
  expect((await download).suggestedFilename()).toBe("product-scene.jpg");
  await click("Social");
  await click("Try recommended · Studio");
  await click("Try Dew Drop Serum");
  await click("Try recommended · Atelier");
  await expect(page.getByText(/Fonts · Cormorant Garamond/)).toBeVisible();
  await click("Design templates");
  await page.getByLabel("Recommend by category").selectOption("Tech");
  await click("Try recommended · Pulse");
  await expect(page.getByText(/Fonts · Anton/)).toBeVisible();
});
test("matcha on marble casts away from the key and retains a short reflection", async ({
  page,
}) => {
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve("../GetCaption-V2-Preview.html")).href);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Photo studio");
  await click("Try Jeju Matcha Latte");
  await page.locator(".sceneBox summary").click();
  await click("Try sunlit marble · Free");
  await expect(
    page.locator(".sceneBox strong").filter({ hasText: "Sunlit marble" }),
  ).toBeVisible();
  const sample = (x, y) =>
    page.getByLabel("Scene preview").evaluate(
      (el, [x, y]) => {
        const bytes = el.getContext("2d").getImageData(x, y, 50, 24).data;
        let sum = 0;
        for (let i = 0; i < bytes.length; i += 4) sum += bytes[i + 1];
        return sum / 1200;
      },
      [x, y],
    );
  const right = await sample(805, 693),
    left = await sample(138, 693);
  await page.getByLabel("Light direction").selectOption("-1");
  await expect.poll(() => sample(805, 693)).toBeGreaterThan(right + 12);
  await expect.poll(() => sample(138, 693)).toBeLessThan(left - 12);
  const gloss = await sample(450, 830);
  await page.getByLabel("Scene reflection").press("Home");
  await expect.poll(() => sample(450, 830)).toBeGreaterThan(gloss + 1);
  const angle = page.getByLabel("Scene angle");
  const direction = page.getByLabel("Light direction");
  for (const degrees of [0.1, -15, 15, -35, 35]) {
    await angle.fill(String(degrees));
    const a = (degrees * Math.PI) / 180;
    // Follow two table patches outside the glass as the camera rolls.
    const patch = (dx) => {
      const dy = Math.abs(degrees) === 35 ? 238 : 204;
      return sample(
        Math.round(512 + dx * Math.cos(a) - dy * Math.sin(a)) - 25,
        Math.round(512 + dx * Math.sin(a) + dy * Math.cos(a)) - 12,
      );
    };
    await direction.selectOption("-1");
    const shaded = await patch(-344),
      lit = await patch(344);
    await direction.selectOption("1");
    await expect.poll(() => patch(-344)).toBeGreaterThan(shaded + 12);
    await expect.poll(() => patch(344)).toBeLessThan(lit - 12);
  }
  await angle.fill("0");
  await page.getByLabel("Scene reflection").fill("43");
  await expect.poll(() => sample(805, 693)).toBeCloseTo(right, 0);
});
test("photo studio delivers ten local channel exports and supports tracing", async ({
  page,
}) => {
  test.setTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().setOffline(true);
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto(pathToFileURL(resolve("../GetCaption-V2-Preview.html")).href);
  await page.getByRole("button", { name: "Photo studio", exact: true }).click();
  const panel = page.locator(".shot"),
    preview = panel.locator(".shotFrame canvas");
  const click = (name) =>
    panel.getByRole("button", { name, exact: true }).click();
  await expect(preview).toHaveAttribute("width", "1600");
  await panel.locator(".sceneBox summary").click();
  const dial = panel.getByLabel("Scene reflection");
  await expect(dial).toHaveValue("0");
  const matte = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await matte).saveAs("test-results/scene-matte.jpg");
  await click("Violet matte · Free");
  await expect(dial).toBeHidden();
  const violet = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await violet).saveAs("test-results/scene-violet.jpg");
  const lighting = panel.getByLabel("Scene lighting");
  // Sample the same three strips across the tilted tumbler body in each pass.
  const brightness = () =>
    panel.getByLabel("Scene preview").evaluate((el) => {
      const pixels = el.getContext("2d").getImageData(0, 0, 1024, 1024).data;
      const s = Math.sin(Math.PI / 13),
        c = Math.cos(Math.PI / 13);
      return [-76, 0, 76].map((x) => {
        let total = 0,
          n = 0;
        for (let i = x - 10; i <= x + 10; i++)
          for (let y = -60; y < 135; y++) {
            const offset =
              4 *
              (1024 * Math.round(512 + i * s + y * c) +
                Math.round(512 + i * c - y * s));
            total +=
              0.2126 * pixels[offset] +
              0.7152 * pixels[offset + 1] +
              0.0722 * pixels[offset + 2];
            n++;
          }
        return total / n;
      });
    });
  const rightKey = await brightness();
  expect(rightKey[2] - rightKey[0]).toBeGreaterThan(35);
  await expect(lighting).toHaveValue("65");
  await lighting.press("Home");
  const reduction = panel.getByLabel("Reduce original lighting");
  await expect(reduction).toHaveValue("100");
  const neutral = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await neutral).saveAs("test-results/scene-neutral.jpg");
  const even = await brightness();
  expect(Math.max(...even) - Math.min(...even)).toBeLessThan(12);
  await reduction.press("Home");
  const unlit = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await unlit).saveAs("test-results/scene-unlit.jpg");
  const originalLight = await brightness();
  expect(Math.min(...even)).toBeGreaterThan(originalLight[0] - 12);
  expect(even[2] - originalLight[2]).toBeGreaterThan(80);
  const edge = panel.getByLabel("Scene edge blend");
  await expect(edge).toHaveValue("72");
  await edge.press("Home");
  await expect(panel.getByLabel("Edge blend", { exact: true })).toHaveValue(
    "0",
  );
  const rawEdge = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await rawEdge).saveAs("test-results/edge-raw.jpg");
  await edge.press("End");
  await expect(edge).toHaveValue("100");
  const fullEdge = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await fullEdge).saveAs("test-results/edge-full.jpg");
  await edge.fill("72");
  await reduction.fill("100");
  await click("Violet matte · Free");
  await expect(lighting).toHaveValue("0");
  await lighting.press("End");
  await expect(lighting).toHaveValue("100");
  const strong = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await strong).saveAs("test-results/scene-strong.jpg");
  await lighting.fill("65");
  const direction = panel.getByLabel("Light direction");
  await expect(direction).toHaveValue("-1");
  await direction.selectOption("1");
  const reverse = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await reverse).saveAs("test-results/scene-reverse.jpg");
  const leftKey = await brightness();
  expect(leftKey[0] - leftKey[2]).toBeGreaterThan(35);
  await panel.getByLabel("Product finish").selectOption("metal");
  await expect(panel.getByLabel("Product finish")).toHaveValue("metal");
  await panel.getByLabel("Product finish").selectOption("balanced");
  await click("Try sunlit marble · Free");
  await expect(direction).toHaveValue("1");
  await expect(dial).toHaveValue("43");
  await expect(panel.getByLabel("Scene preview")).toBeVisible();
  const sample = page.waitForEvent("download");
  await click("Save scene JPG");
  await (await sample).saveAs("test-results/scene-marble.jpg");
  const floorPrint = () =>
    panel.getByLabel("Scene preview").evaluate((el) =>
      el
        .getContext("2d")
        .getImageData(330, 826, 364, 126)
        .data.reduce((h, x) => Math.imul(h ^ x, 16777619), 1),
    );
  const polished = await floorPrint();
  await dial.press("Home");
  await expect(dial).toHaveValue("0");
  await expect.poll(floorPrint).not.toBe(polished);
  await panel.getByLabel("Scene angle").press("ArrowRight");
  await expect(panel.getByLabel("Scene angle")).toHaveValue("0.1");
  await expect(panel.getByLabel("Straighten product")).toHaveValue("-15.6");
  await panel.locator(".sceneBox summary").click();
  for (const type of ["social", "market"]) {
    await click(type === "social" ? "Social" : "Marketplace");
    if (type === "social") {
      await panel
        .getByLabel("Social headline")
        .fill("Coffee 라벤더빛 커피 타임");
      await panel.locator(".typePicker summary").click();
      const prints = new Set();
      for (const option of await panel.locator(".typeGrid button").all()) {
        await option.click();
        await expect(
          panel.getByRole("button", { name: "All 5 · ZIP" }),
        ).toBeEnabled();
        prints.add(
          await preview.evaluate((el) =>
            el
              .getContext("2d")
              .getImageData(0, 155, 1080, 220)
              .data.reduce((h, x) => Math.imul(h ^ x, 16777619), 1),
          ),
        );
      }
      expect(prints.size).toBe(10);
      await panel.getByLabel("Korean font").selectOption("black-han-sans");
      await expect(panel.locator(".typePicker summary")).toContainText(
        "검은고딕",
      );
      await click("Anton");
      await click("Design templates");
      for (const name of [
        "Studio",
        "Pulse",
        "Matcha",
        "Sorbet",
        "Muse",
        "Atelier",
      ]) {
        await click(name + " template");
        await expect(
          panel.getByRole("button", { name: name + " template" }),
        ).toHaveAttribute("aria-pressed", "true");
        await expect(
          panel.getByRole("button", { name: "All 5 · ZIP" }),
        ).toBeEnabled();
        await expect(panel.getByLabel("Social headline")).toHaveValue(
          "Coffee 라벤더빛 커피 타임",
        );
      }
      await expect(
        panel.locator(".templateGrid canvas[width='216']"),
      ).toHaveCount(6);
      await panel
        .locator(".templateGrid")
        .screenshot({ path: "test-results/templates.png" });
    }
    await expect(preview).toHaveAttribute(
      "width",
      type === "social" ? "1080" : "2000",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    if (type === "market")
      expect(
        await preview.evaluate((el) => [
          ...el.getContext("2d").getImageData(1, 1, 1, 1).data,
        ]),
      ).toEqual([255, 255, 255, 255]);
    const pending = page.waitForEvent("download");
    await click("All 5 · ZIP");
    const zip = unzipSync(await readFile(await (await pending).path()));
    expect(Object.keys(zip)).toHaveLength(5);
    for (const [id, [, w, h, group]] of Object.entries(formats))
      if (group === type) {
        const file = Buffer.from(zip[id + "-" + w + "x" + h + ".jpg"]);
        const pos = file.indexOf(Buffer.from([255, 192]));
        expect(pos).toBeGreaterThan(0);
        expect(file.readUInt16BE(pos + 5)).toBe(h);
        expect(file.readUInt16BE(pos + 7)).toBe(w);
      }
  }
  await click("Refine edges");
  const brush = panel.getByLabel("Refine product mask");
  await brush.click({ position: { x: 120, y: 100 } });
  await click("Restore");
  await brush.click({ position: { x: 120, y: 100 } });
  await click("Undo stroke");
  await click("Outline");
  const guide = panel.locator(".shotGuide");
  for (const [x, y] of [
    [100, 15],
    [180, 60],
    [120, 190],
    [50, 150],
  ])
    await guide.click({ position: { x, y } });
  await expect(preview).toBeVisible();
  await click("Clear outline");
  await expect(preview).toBeHidden();
  await click("Original");
  await expect(preview).toBeVisible();
  await panel.getByLabel("Studio photo").setInputFiles("public/products.webp");
  await expect(panel.getByLabel("Background sensitivity")).toBeVisible();
  await click("Original");
  await expect(preview).toBeVisible();
  expect(errors).toEqual([]);
});
test("design a photo page offline and download both formats", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().setOffline(true);
  await page.setViewportSize({ width: 1280, height: 920 });
  await page.goto(pathToFileURL(resolve("../GetCaption-V2-Preview.html")).href);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByText("Cloud Tumbler", { exact: true }).click();
  await click("Design page");
  const proof = page.getByLabel("Product page preview");
  await expect(proof).toHaveAttribute("width", "1080");
  await expect(proof).toBeVisible();
  await page
    .locator(".designer")
    .screenshot({ path: "test-results/designer.png" });
  const download = async (ext) => {
    const pending = page.waitForEvent("download");
    await click("Download " + ext);
    const file = await pending;
    const data = await readFile(await file.path());
    expect(file.suggestedFilename()).toMatch(
      new RegExp("-page[.]" + ext.toLowerCase() + "$"),
    );
    expect(data.length).toBeGreaterThan(16000);
    if (ext === "PNG") {
      expect(data.readUInt32BE(16)).toBe(1080);
      expect(data.readUInt32BE(20)).toBe(
        Number(await proof.getAttribute("height")),
      );
      expect(data.readUInt32BE(20)).toBeGreaterThan(1300);
    } else expect(data.readUInt16BE(0)).toBe(0xffd8);
  };
  await download("PNG");
  await click("Design templates");
  await click("Matcha template");
  await expect(
    page.getByRole("button", { name: "Split", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".templateGrid canvas[width='216']")).toHaveCount(
    6,
  );
  await page
    .locator(".templateGrid")
    .screenshot({ path: "test-results/page-templates.png" });
  await download("PNG");
  await click("Social & market images");
  await click("Mint backdrop");
  await click("Use studio shot on detail page");
  await expect(proof).toBeVisible();
  await click("Social & market images");
  await expect(
    page.getByRole("button", { name: "Mint backdrop" }),
  ).toHaveAttribute("aria-pressed", "true");
  await click("Detail page");
  await click("Cover");
  await click("Onyx palette");
  await page.getByLabel("Photo framing").selectOption("Fill");
  await page.setViewportSize({ width: 320, height: 820 });
  await page
    .getByRole("region", { name: "Page designer" })
    .getByLabel("Headline")
    .fill("매일의 커피 한 잔");
  await expect(proof).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await download("JPG");
  await click("Remove design photo");
  await page.getByLabel("Design photo").setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByText(/Choose a readable/)).toBeVisible();
  await page.getByLabel("Design photo").setInputFiles("public/products.webp");
  await expect(proof).toBeVisible();
  await click("Back to copy");
  await click("Product page");
  await expect(page.locator("#out3")).toHaveValue("매일의 커피 한 잔");
  await click("Design page");
  await expect(proof).toBeVisible();
  expect(errors).toEqual([]);
});
test("photo preview stays local until consent, review before applying", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.route("**/api/auth/session", (r) =>
    r.fulfill({
      json: { user: { id: "fixture" }, expires: "2099-01-01T00:00:00Z" },
    }),
  );
  await page.route("**/api/checkUsage", (r) =>
    r.fulfill({ json: { plan: "free", remaining: 2, credits: 0 } }),
  );
  await page.route("**/?photo-test", async (r) => {
    const res = await r.fetch();
    await r.fulfill({
      response: res,
      body: (await res.text())
        .replace('"ai":false', '"ai":true')
        .replace('"auth":false', '"auth":true'),
    });
  });
  let sent = [];
  await page.route("**/api/photo", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({
      json: {
        captions: {
          name: "Purple tumbler",
          category: "Home & living",
          features: "Purple lid\nMatching straw",
        },
      },
    });
  });
  await page.goto("/?photo-test");
  const input = page.getByLabel("Product photo file");
  await input.setInputFiles({
    name: "invalid.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not a photo"),
  });
  await expect(page.getByText(/Choose a readable/)).toBeVisible();
  await input.setInputFiles("public/products.webp");
  await page.getByRole("button", { name: "Remove photo" }).click();
  await input.setInputFiles("public/products.webp");
  const analyze = page.getByRole("button", { name: /Analyze photo/ });
  await expect(analyze).toBeVisible();
  expect(sent.length).toBe(0);
  await analyze.click();
  const use = page.getByRole("button", { name: "Use these details" });
  await expect(use).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(Object.keys(sent[0]).sort()).toEqual(["language", "pixels"]);
  expect(sent[0].pixels).toHaveLength(384 * 384 * 4);
  const name = page.getByPlaceholder("e.g. Cloud Tumbler");
  await expect(name).toHaveValue("");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await use.click();
  await expect(name).toHaveValue("Purple tumbler");
  await name.fill("Edited cup");
  await page
    .getByRole("button", { name: "Generate copy", exact: true })
    .click();
  await expect(page.locator("#out0")).toHaveValue(/Edited cup/);
  expect(sent.length).toBe(1);
});
test("checkout return waits for a delayed paid order without a second payment", async ({
  page,
}) => {
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: { user: { id: "fixture" }, expires: "2099-01-01T00:00:00Z" },
    }),
  );
  let reads = 0;
  await page.route("**/api/billing/access", (route) =>
    route.fulfill({
      json:
        ++reads === 1
          ? { plan: "free", remaining: 3, credits: 50 }
          : { plan: "pro", remaining: 500, credits: 50, manage: true },
    }),
  );
  await page.route("**/?checkout=return", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /"store":null/,
      '"store":"test"',
    );
    await route.fulfill({ response, body });
  });
  await page.addInitScript(() =>
    sessionStorage.setItem("gc.pending", JSON.stringify({ plan: "pro" })),
  );
  await page.goto("/?checkout=return");
  await expect(page.getByText("Checking your purchase…")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Buy 50 credits", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("500 included AI credits left · 50 extra credits"),
  ).toBeVisible();
  await expect(page.getByText("Pro plan", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect(reads).toBe(2);
  // The new plan should unlock channel exports without reloading the page.
  await page.route("**/api/billing/batch", async (route) => {
    const { rows, channel } = route.request().postDataJSON();
    await route.fulfill({
      contentType: "text/csv; charset=utf-8",
      body: channelCsv(rows, channel, "pro"),
    });
  });
  await page.locator('input[accept=".csv"]').setInputFiles({
    name: "shop.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "name,category,features,target,tone,language\nカップ,Other,白い磁器,,Warm,日本語",
    ),
  });
  await expect(page.locator(".channelPreview")).toContainText("Rakuten");
  await page.getByLabel("Export format").selectOption("Shopify");
  const downloaded = page.waitForEvent("download");
  await page.getByText("Export catalog", { exact: true }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe("getcaption-shopify.csv");
  const item = Papa.parse(await readFile(await file.path(), "utf8"), {
    header: true,
  }).data[0];
  expect(item.Market).toBe("JP");
  expect(item["Product description"]).toContain("白い磁器");
});
test("market previews keep names, isolate translations and export only active channels", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page.getByText("Translate for local markets").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Local features")).toHaveValue(/600 ml/);
  await expect(dialog.getByText(/#텀블러/).first()).toBeVisible();
  await dialog.getByLabel("Sell in").selectOption("JP");
  await expect(
    dialog.getByText("Rakuten", { exact: true }).first(),
  ).toBeVisible();
  await expect(dialog.getByLabel("Local features")).toHaveValue(/ストロー/);
  await page.setViewportSize({ width: 1280, height: 1450 });
  await dialog.screenshot({ path: "test-results/market-studio.png" });
  await expect(dialog.getByText("Export CSV")).toBeDisabled();
  await dialog.getByLabel("Sell in").selectOption("KR");
  await expect(
    dialog.getByRole("button", { name: "Etsy", exact: true }),
  ).toBeDisabled();
  const download = page.waitForEvent("download");
  await dialog.getByText("Export CSV").click();
  const data = Papa.parse(
    await readFile(await (await download).path(), "utf8"),
    { header: true },
  ).data;
  expect(new Set(data.map((row) => row.channel)).size).toBe(1);
  expect(
    data.every(
      (row) =>
        row.product === "Cloud Tumbler" &&
        row.market === "KR" &&
        row.channel === "Instagram",
    ),
  ).toBeTruthy();
  await page.setViewportSize({ width: 320, height: 820 });
  expect(
    await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await dialog.getByLabel("Original features").fill("Blue 50 ml");
  await expect(dialog.getByLabel("Local features")).toHaveValue("");
  await expect(dialog.getByText("Export CSV")).toBeDisabled();
  await dialog.getByLabel("Local features").fill("ブルー 50 ml");
  await dialog.getByLabel("Local audience").fill("旅行好きの方");
  await expect(dialog.getByText("Export CSV")).toBeEnabled();
  await dialog.getByLabel("Sell in").selectOption("FR");
  await expect(dialog.getByLabel("Local features")).toHaveValue("");
  expect((await request.post("/api/translate", { data: {} })).status()).toBe(
    503,
  );
});

test("library searches edited copy and exports only selected sets across filters", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/");
  for (const [name, copy] of [
    ["Cloud Tumbler", "=1+2"],
    ["Dew Drop Serum", "아침, 수분 케어"],
    ["Jeju Matcha Latte", "Smooth tea"],
  ]) {
    await page.getByText(name, { exact: true }).first().click();
    await page.locator("#out0").fill(copy);
    await page.getByText("Save", { exact: true }).click();
  }
  await page.reload();
  const library = page.getByRole("button", { name: "Library", exact: true });
  await library.click();
  const search = page.getByLabel("Search products");
  const csv = page.getByRole("button", { name: /Export CSV/ });
  await expect(csv).toBeDisabled();
  await search.fill("수분 serum");
  await page.getByText("Select 1 found").click();
  await search.fill("TUMBLER");
  await expect(
    page.getByRole("status").filter({ hasText: /outside this search/ }),
  ).toBeVisible();
  await page.getByLabel("Select Cloud Tumbler").check();
  await expect(csv).toHaveText(/\(2\)/);
  expect(
    await page
      .locator("dialog")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  const file = page.waitForEvent("download");
  await csv.click();
  const data = await readFile(await (await file).path(), "utf8");
  const { data: rows, errors } = Papa.parse(data, { header: true });
  expect(errors).toEqual([]);
  expect(rows.map((x) => x.name)).toEqual(["Dew Drop Serum", "Cloud Tumbler"]);
  expect(rows.map((x) => x["Ad A"])).toEqual(["아침, 수분 케어", "'=1+2"]);
  expect(Object.keys(rows[0])).toHaveLength(15);
  await page.getByText("Clear all", { exact: true }).click();
  await expect(csv).toBeDisabled();
  await search.fill("");
  await page.getByText("Select 3 sets").click();
  await page.keyboard.press("Escape");
  await library.click();
  await expect(csv).toBeDisabled();
});
test("strip forwarded OAuth parameters before rendering the studio", async ({
  request,
  page,
}) => {
  const response = await request.get("/?code=demo-code&state=demo-state", {
    maxRedirects: 0,
  });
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
test("studio samples open the chosen output and comparing plans keeps the catalog", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Start writing").click();
  await expect(page.getByPlaceholder("e.g. Cloud Tumbler")).toBeFocused();
  await button("Headline").click();
  const title = await page.locator(".draftPrint blockquote").innerText();
  await button("Explore all 9 drafts").click();
  await expect(page.locator("#out3")).toHaveValue(title);
  await page.locator("#out3").fill("Keep my edited headline");
  await button("SEO").click();
  await button("Explore all 9 drafts").click();
  await expect(page.locator(".sampleReader section").first()).toContainText(
    await page.locator(".draftPrint blockquote").innerText(),
  );
  await button("Back to my product").click();
  await expect(page.locator("#out3")).toHaveValue("Keep my edited headline");
  await button("Import CSV").click();
  await button("Try sample products").click();
  await button("Next product").click();
  await button("Compare plans").click();
  await expect(page.locator(".priceTop")).toBeInViewport();
  await button("Back to catalog").click();
  await expect(page.locator(".channelPreview")).toContainText("Cloud Tumbler");
  await expect(page.locator(".catalogTools summary")).toBeInViewport();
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
      "photo",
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
  await page.goto(pathToFileURL(resolve("../GetCaption-V2-Preview.html")).href);
  await page.getByText(/Try a photo example/).click();
  await page.getByRole("button", { name: "Use sample details" }).click();
  await expect(page.getByPlaceholder("e.g. Cloud Tumbler")).toHaveValue(
    /텀블러/,
  );
  await page
    .getByRole("button", { name: "Generate copy", exact: true })
    .click();
  await expect(page.locator("#out0")).toHaveValue(/텀블러/);
  await expect(page.locator(".area textarea")).not.toHaveValue(/600/);
  await page.reload();
  await page.getByText("Translate for local markets").click();
  await expect(
    page.getByRole("dialog").getByLabel("Local features"),
  ).toHaveValue(/600 ml/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByRole("button", { name: /Beauty Dew Drop Serum/ }).click();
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
  await expect(page.getByText("Try sample products")).toBeInViewport();
  await page.getByText("Try sample products").click();
  const next = page.getByRole("button", { name: "Next product" });
  await next.click();
  await expect(page.locator(".channelPreview")).toContainText("Cloud Tumbler");
  await next.click();
  await expect(next).toBeDisabled();
  await page.getByText("Clear catalog").click();
  await expect(page.locator(".channelPreview")).toHaveCount(0);
  await page
    .getByLabel("Export format")
    .selectOption({ label: "Basic copy kit · English & Korean" });
  const data =
    "name,category,features,target,tone,language\n" +
    [1, 2, 3, 4]
      .map((i) => "Item" + i + ",Beauty,Water based,,Warm,English")
      .join("\n");
  await page.locator('input[accept=".csv"]').setInputFiles({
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
  const format = page.getByLabel("Export format");
  await expect(format.locator('option[value="Shopify"]')).toBeDisabled();
  await format.selectOption("Instagram");
  await expect(page.locator(".channelPreview")).toContainText("#Item1");
  const social = page.waitForEvent("download");
  await page.getByText("Export first 3 products").click();
  const posts = Papa.parse(
    await readFile(await (await social).path(), "utf8"),
    { header: true },
  ).data;
  expect(posts).toHaveLength(3);
  expect(posts[2].Hashtags).toContain("#Item3");
  await expect(
    page.getByRole("link", { name: /Ask about Pro/ }),
  ).toHaveAttribute("href", /^mailto:getcaption\.service@gmail.com/);
  await page.goto("/guide");
  await expect(page.getByText(/Ask about sponsoring/)).toHaveAttribute(
    "href",
    /^mailto:getcaption\.service@gmail.com/,
  );
});

test("extra credit buttons align below prices without wrapping into a second row", async ({
  page,
}) => {
  await page.route("**/api/billing/**", (route) => route.abort());
  await page.route("**/", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /"store":null/,
      '"store":"test"',
    );
    await route.fulfill({ response, body });
  });
  await page.goto("/");
  await page.getByText("Pricing").click();
  const packs = page.locator(".pack");
  await expect(packs.getByRole("button")).toHaveCount(3);
  for (const width of [1440, 1024, 768, 600, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    await packs.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const positions = await packs.locator(":scope > div").evaluateAll((cards) =>
      cards.map((card) => {
        const price = card.querySelector("strong").getBoundingClientRect();
        const button = card.querySelector("button").getBoundingClientRect();
        return [
          price.top,
          button.top,
          button.top - price.bottom,
          card.scrollWidth - card.clientWidth,
        ];
      }),
    );
    for (const [, , gap, overflow] of positions) {
      expect(gap).toBeGreaterThanOrEqual(7);
      expect(overflow).toBe(0);
    }
    expect(new Set(positions.map((p) => p[1])).size).toBe(width > 740 ? 1 : 3);
    await packs.screenshot({ path: "test-results/packs-" + width + ".png" });
  }
});
test("monthly and annual plans display consistent price and credit pack on mobile and desktop", async ({
  page,
}) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 940 });
    await page.goto("/");
    await page.getByText("Pricing").click();
    await expect(page.locator(".tier.business strong")).toHaveText("$69.99");
    await expect(page.locator(".tier.pro strong")).toHaveText("$29.99");
    await page.getByRole("button", { name: /Annual/ }).click();
    await expect(page.locator(".tier.business strong")).toHaveText("$671.90");
    await expect(page.locator(".tier.pro strong")).toHaveText("$287.90");
    await expect(page.locator(".pack")).toContainText("$6.99");
    for (const price of ["$14.99", "$39.99"])
      await expect(page.locator(".pack")).toContainText(price);
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBe(0);
    await page.screenshot({ path: "test-results/plans-" + width + ".png" });
  }
});
test("AdSense verification does not turn on advertising", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(
    page.locator('meta[name="google-adsense-account"]'),
  ).toHaveAttribute("content", "ca-pub-7188865346096419");
  const ads = await request.get("/ads.txt");
  expect((await ads.text()).trim()).toBe(
    "google.com, pub-7188865346096419, DIRECT, f08c47fec0942fa0",
  );
  await page.goto("/guide");
  await expect(page.locator('script[src*="googlesyndication"]')).toHaveCount(0);
});

test("uploaded product keeps shadow and reflection in camera coordinates", async ({
  page,
}) => {
  test.setTimeout(45000);
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve("../GetCaption-V2-Preview.html")).href);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Photo studio");
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 400;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#8e1431";
    ctx.fillRect(120, 40, 160, 320);
    return c.toDataURL().split(",")[1];
  });
  await page
    .getByLabel("Studio photo")
    .setInputFiles({
      name: "box.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  await page.locator(".sceneBox summary").click();
  const angle = page.getByLabel("Scene angle"),
    preview = page.getByLabel("Scene preview");
  await expect(angle).toHaveValue("0");
  const shadow = page.getByLabel("Shadow", { exact: true }),
    reflection = page.getByLabel("Scene reflection");
  for (const bg of [
    "Matte paper",
    "Violet matte",
    "Sunlit marble",
    "Custom background",
  ]) {
    if (bg === "Custom background")
      await page
        .getByLabel(/Use your own background/)
        .setInputFiles("public/sunlit-marble.jpg");
    else if (bg !== "Matte paper")
      await click(
        bg === "Violet matte"
          ? "Violet matte · Free"
          : "Try sunlit marble · Free",
      );
    await expect(
      page.locator(".sceneBox strong").filter({ hasText: bg }),
    ).toBeVisible();
    const violet = bg === "Violet matte";
    await page.getByLabel("Light direction").selectOption("1");
    for (const degrees of [-25, 25]) {
      await angle.fill(String(degrees));
      const patch = (x, y) =>
        preview.evaluate(
          (el, [x, y, a]) => {
            const ctx = el.getContext("2d");
            const data = ctx.getImageData(
              Math.round(512 + x * Math.cos(a) - y * Math.sin(a)) - 6,
              Math.round(512 + x * Math.sin(a) + y * Math.cos(a)) - 6,
              12,
              12,
            ).data;
            return (
              data.reduce((sum, v, i) => sum + (i % 4 === 1 ? v : 0), 0) / 144
            );
          },
          [x, y, (degrees * Math.PI) / 180 + (violet ? Math.PI / 13 : 0)],
        );
      await shadow.fill("0");
      const read = () => patch(250, violet ? 339 : 256);
      const bright = await read();
      await shadow.fill("100");
      await expect.poll(read).toBeLessThan(bright - 3);
      if (!violet) {
        await reflection.fill("0");
        const bare = await patch(0, 340);
        await reflection.fill("80");
        await expect.poll(() => patch(0, 340)).toBeLessThan(bare - 10);
      }
    }
  }
});
