import test from "node:test";
import assert from "node:assert/strict";
import {
  sampleFor,
  markets,
  checkTranslation,
  compose,
  validTranslation,
  deviceTranslation,
  campaignCsv,
} from "../lib/markets.mjs";
import { examples } from "../lib/studio.mjs";
import { handle } from "../lib/gate.mjs";

test("local samples preserve measures and give six exports per market", () => {
  for (const p of examples)
    for (const [market, [, code]] of Object.entries(markets)) {
      const local =
        code === "en"
          ? { ...p, keyword: p.category }
          : checkTranslation(p, sampleFor(p, code));
      const blocks = compose(p.name, local, market);
      assert.equal(Object.keys(blocks).length, 6);
      assert.match(blocks.Instagram.fields[1][1], /#/);
      const tags = blocks.Etsy.fields[1][1].split(", ");
      assert.ok(
        tags.length <= 13 && tags.every((x) => Array.from(x).length <= 20),
      );
      assert.ok(blocks.Listing.fields[0][1].includes(p.name));
    }
  assert.equal(sampleFor({ ...examples[1], features: "new" }, "ja"), null);
  assert.ok(campaignCsv("KR", "=2+2", []).startsWith("\ufeff"));
  assert.match(
    campaignCsv("US", "=2+2", [{ name: "SEO", fields: [["A", "+danger"]] }]),
    /"'=2\+2",SEO,A,"'\+danger"/,
  );
});
test("on-device translation releases resources and rejects changed units and extra numbers", async () => {
  const p = examples[1];
  const correct = sampleFor(p, "ko");
  for (const replacement of ["600 g", "60 ml", "600 ml 12"])
    assert.throws(() =>
      checkTranslation(p, { ...correct, features: replacement }),
    );
  let released = false;
  const api = {
    create: async () => ({
      translate: async (text) =>
        text === p.features
          ? correct.features
          : text === p.target
            ? correct.target
            : correct.keyword,
      destroy() {
        released = true;
      },
    }),
  };
  assert.deepEqual(await deviceTranslation(p, "en", "ko", api), correct);
  assert.ok(released);
});
const env = {
  AI_ENABLED: "true",
  OPENAI_API_KEY: "mock",
  ACCOUNT_SECRET: "a".repeat(32),
  SUPABASE_URL: "https://test.supabase.co",
  SUPABASE_SECRET_KEY: "mock",
  NEXTAUTH_URL: "https://example.com",
};
const input = {
  market: "JP",
  from: "en",
  product: { ...examples[1], language: "日本語" },
};
async function run(
  body = input,
  plan = "pro",
  user = "test",
  value = sampleFor(input.product, "ja"),
  mode = "translate",
) {
  const calls = [];
  const res = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      return { data, calls, status: this.code || 200 };
    },
  };
  return handle(
    mode,
    {
      method: "POST",
      body,
      headers: { origin: env.NEXTAUTH_URL, "content-type": "application/json" },
    },
    res,
    async () => ({ user: { id: user } }),
    env,
    async (url, init) => {
      const payload = JSON.parse(init.body);
      calls.push(payload);
      if (url.includes("supabase"))
        return Response.json({
          status: plan === "free" && payload.p_premium ? "upgrade" : "ok",
          remaining: 2,
          credits: 0,
          plan,
        });
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { content: JSON.stringify(value) },
          },
        ],
      });
    },
  );
}
test("translation enforces plan, source, language, session and one reservation", async () => {
  assert.ok(validTranslation(input));
  assert.equal((await run({ ...input, market: "KR" })).status, 400);
  assert.equal((await run({ ...input, from: "constructor" })).status, 400);
  assert.equal((await run(input, "pro", "")).calls.length, 0);
  const free = await run(input, "free");
  assert.equal(free.status, 403);
  assert.equal(free.calls.length, 1);
  const accepted = await run();
  assert.equal(accepted.status, 200);
  assert.equal(accepted.calls.length, 2);
  assert.equal(accepted.calls[0].p_reserve, true);
  assert.equal(accepted.calls[1].store, false);
  assert.equal(
    (
      await run(input, "pro", "test", {
        ...sampleFor(input.product, "ja"),
        features: "800 ml",
      })
    ).status,
    502,
  );
  const kr = await run(
    {
      ...input,
      market: "KR",
      product: { ...input.product, language: "한국어" },
    },
    "free",
    "test",
    sampleFor(input.product, "ko"),
  );
  assert.equal(kr.status, 200);
  assert.equal(kr.calls[0].p_action, "translate");
  const extra = {
    ...sampleFor(input.product, "ja"),
    heading: "Heading",
    caption: "Caption",
    meta: "Meta",
    script: "Script",
    listing: "Listing",
    story: "Story",
  };
  const full = await run(input, "pro", "test", extra, "bundle");
  assert.equal(full.status, 200);
  assert.equal(full.calls[0].p_action, "bundle");
  assert.equal(full.data.captions.copy.caption, "Caption");
  assert.match(full.calls[1].messages[0].content, /Rakuten/);
  for (const script of [" CAPTION ", "容量 800 ml", "600 kg", "５０% off"]) {
    assert.equal(
      (await run(input, "pro", "test", { ...extra, script }, "bundle")).status,
      502,
    );
  }
  assert.equal((await run(input, "free", "test", extra, "bundle")).status, 403);
  assert.equal(
    (await run(input, "pro", "test", { ...extra, meta: "" }, "bundle")).status,
    502,
  );
  assert.equal(kr.calls[0].p_premium, false);
});
