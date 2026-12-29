import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { handle } from "../lib/gate.mjs";
import { photoRequest, validPhoto, readPhoto } from "../lib/photo.mjs";
const payload = {
  pixels: Buffer.alloc(384 * 384 * 3, 185).toString("base64"),
  language: "English",
};
const details = {
  identified: true,
  name: "Bottle",
  features: "Amber finish",
  category: "Beauty",
};
test("photo takes fixed RGB only and builds metadata-free PNG", () => {
  assert.ok(validPhoto(payload));
  for (const pixels of [
    "https://example.org",
    "data:image/svg+xml,",
    payload.pixels.slice(1),
    payload.pixels.slice(1) + "!",
  ])
    assert.ok(!validPhoto({ ...payload, pixels }));
  assert.ok(!validPhoto({ ...payload, filename: "file" }));
  const image = photoRequest(payload).messages[1].content[0].image_url;
  const data = Buffer.from(image.url.split(",")[1], "base64");
  assert.equal(data.readUInt32BE(16), 384);
  assert.equal(data.readUInt32BE(20), 384);
  const rows = inflateSync(data.subarray(41, 41 + data.readUInt32BE(33)));
  assert.equal(rows.length, 384 * (384 * 3 + 1));
  assert.equal(rows[1], 185);
  assert.equal(rows[1153], 0);
  for (const bad of [
    { identified: false },
    { features: "600 ml" },
    { category: "Invalid" },
    { name: "" },
  ])
    assert.throws(() => readPhoto(JSON.stringify({ ...details, ...bad })));
});
test("photo requires a user, reserves one basic action, restores bad responses and gates premium languages", async () => {
  const env = {
    OPENAI_API_KEY: "fake",
    ACCOUNT_SECRET: "x".repeat(32),
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SECRET_KEY: "fake",
    NEXTAUTH_URL: "https://example.org",
    AI_ENABLED: "true",
  };
  async function run(body = payload, user = true, identified = true) {
    const calls = [];
    let status = 200;
    const data = await handle(
      "photo",
      {
        method: "POST",
        headers: {
          origin: env.NEXTAUTH_URL,
          "content-type": "application/json",
        },
        body,
      },
      {
        setHeader() {},
        json: (x) => x,
        status(x) {
          status = x;
          return this;
        },
      },
      async () => (user ? { user: { id: "test" } } : null),
      env,
      async (url, opt) => {
        const b = JSON.parse(opt.body);
        calls.push(b);
        if (url.endsWith("gc_restore_ai")) return Response.json(true);
        if (url.includes("supabase"))
          return Response.json({
            plan: "free",
            status: b.p_premium ? "upgrade" : "ok",
            credits: 0,
            remaining: 2,
          });
        return Response.json({
          choices: [
            {
              finish_reason: "stop",
              message: { content: JSON.stringify({ ...details, identified }) },
            },
          ],
        });
      },
    );
    return { calls, data, status };
  }
  assert.equal((await run(payload, false)).status, 401);
  assert.equal((await run({ ...payload, language: "日本語" })).status, 403);
  assert.equal((await run({ ...payload, pixels: "" })).calls.length, 0);
  const ok = await run();
  assert.equal(ok.data.captions.name, "Bottle");
  assert.equal(ok.calls.length, 2);
  assert.equal(ok.calls[0].p_action, "basic");
  assert.equal(ok.calls[1].store, false);
  assert.equal(ok.calls[1].max_completion_tokens, 360);
  const bad = await run(payload, true, false);
  assert.equal(bad.status, 502);
  assert.equal(bad.calls.length, 3);
  assert.equal(bad.calls[2].p_request, bad.calls[0].p_request);
});
