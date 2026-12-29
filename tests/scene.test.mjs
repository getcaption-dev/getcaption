import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../lib/gate.mjs";
import { validScene } from "../lib/image-service.mjs";
import { recommend } from "../lib/scenes.mjs";
const photo = {
  scene: "studio",
  pixels: Buffer.alloc(768 * 768 * 3, 177).toString("base64"),
};
const env = {
  AI_ENABLED: "true",
  OPENAI_API_KEY: "chat",
  OPENAI_IMAGE_KEY: "separate",
  IMAGE_STUDIO_ENABLED: "true",
  ACCOUNT_SECRET: "x".repeat(32),
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SECRET_KEY: "fake",
  NEXTAUTH_URL: "https://example.org",
};
test("recommendations follow local category and product name", () => {
  assert.equal(recommend("Tech"), "Pulse");
  assert.equal(recommend("Beauty"), "Atelier");
  assert.equal(recommend("", "말차 라떼"), "Matcha");
});
test("scene payloads isolate local background mode", () => {
  assert.ok(validScene(photo));
  assert.ok(validScene({ ...photo, scene: "violet" }));
  assert.ok(!validScene({ scene: "violet" }));
  assert.ok(!validScene({ ...photo, scene: "marble" }));
  assert.ok(validScene({ scene: "marble" }));
  for (const b of [
    null,
    { scene: "constructor" },
    { scene: "cafe", pixels: "bad" },
    { scene: "studio", pixels: "bad" },
    { scene: "night", prompt: "oops" },
  ])
    assert.ok(!validScene(b));
});
test("images enforce premium reserve, separate key, metadata-free reshoot and compensation", async () => {
  async function run(
    body,
    { enabled = true, paid = true, ok = true, signed = true } = {},
  ) {
    const calls = [];
    let status = 200;
    const result = await handle(
      "scene",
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
        status(n) {
          status = n;
          return this;
        },
        json: (x) => x,
      },
      async () => (signed ? { user: { id: "fixture" } } : null),
      { ...env, IMAGE_STUDIO_ENABLED: String(enabled) },
      async (url, opt) => {
        calls.push({ url, opt });
        if (url.endsWith("gc_restore_ai")) return Response.json(true);
        if (url.includes("supabase"))
          return Response.json({
            plan: paid ? "pro" : "free",
            remaining: 0,
            credits: 0,
            status: paid ? "ok" : "upgrade",
          });
        return Response.json({
          data: [
            {
              b64_json: ok
                ? Buffer.concat([
                    Buffer.from("ffd8ff", "hex"),
                    Buffer.alloc(1024),
                    Buffer.from("ffd9", "hex"),
                  ]).toString("base64")
                : "bad",
            },
          ],
        });
      },
    );
    return { status, calls, result };
  }
  assert.equal((await run(photo, { enabled: false })).calls.length, 0);
  assert.equal((await run(photo, { signed: false })).status, 401);
  assert.equal((await run(photo, { paid: false })).status, 403);
  const shot = await run(photo);
  assert.equal(shot.status, 200);
  const reserve = JSON.parse(shot.calls[0].opt.body);
  assert.equal(reserve.p_action, "bundle");
  assert.equal(reserve.p_premium, true);
  const { url, opt } = shot.calls[1];
  assert.ok(url.endsWith("/edits"));
  assert.equal(opt.headers.Authorization, "Bearer separate");
  assert.equal(opt.body.get("model"), "gpt-image-2.6-flare");
  const png = Buffer.from(await opt.body.get("image[]").arrayBuffer());
  assert.equal(png.readUInt32BE(16), 768);
  const bg = await run({ scene: "cafe" });
  const violet = await run({ ...photo, scene: "violet" });
  assert.ok(violet.calls[1].url.endsWith("/edits"));
  assert.match(violet.calls[1].opt.body.get("prompt"), /matte violet/);
  for (const job of [shot, violet]) {
    assert.match(
      job.calls[1].opt.body.get("prompt"),
      /neutralize the original lighting.*Then relight/,
    );
    assert.match(job.calls[1].opt.body.get("prompt"), /contact shadow/);
  }
  assert.ok(bg.calls[1].url.endsWith("/generations"));
  assert.ok(!bg.calls[1].opt.body.includes("pixels"));
  const fail = await run(photo, { ok: false });
  assert.equal(fail.status, 502);
  assert.equal(
    JSON.parse(fail.calls[2].opt.body).p_request,
    JSON.parse(fail.calls[0].opt.body).p_request,
  );
});
