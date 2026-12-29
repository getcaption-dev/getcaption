import test from "node:test";
import assert from "node:assert/strict";
import { matte, formats } from "../lib/product-shot.mjs";
import { blendRim } from "../lib/edge-blend.mjs";
test("rim removes light spill without changing the core, erased background or narrow lines", () => {
  const n = 96;
  const raw = new Uint8ClampedArray(n * n * 4);
  const index = (x, y = 48) => (y * n + x) * 4;
  const background = new Uint8ClampedArray(raw.length);
  for (let y = 0; y < n; y++) {
    for (let x = 24; x < 72; x++)
      raw.set(
        x === 24 ? [244, 235, 253, 255] : [98, 62, 145, 255],
        index(x, y),
      );
    raw.set([245, 209, 230, 255], index(12, y));
  }
  const edited = raw.slice();
  blendRim(edited, background, n, n, 8, 0);
  assert.deepEqual(edited, raw);
  blendRim(edited, background, n, n, 8, 72);
  assert.ok(edited[index(24)] < 190);
  for (const x of [12, 23, 48, 74])
    assert.deepEqual(
      edited.slice(index(x), index(x) + 4),
      raw.slice(index(x), index(x) + 4),
    );
  assert.ok(edited[index(24) + 3] > 200);
});
test("studio isolates connected product while dropping a speck and keeping its interior", () => {
  const w = 32,
    pixels = new Uint8ClampedArray(w * w * 4).fill(255);
  for (let y = 5; y < 27; y++)
    for (let x = 7; x < 24; x++) pixels[(y * w + x) * 4] = 50;
  pixels[4 * (w + 1)] = 0;
  pixels[4 * (16 * w + 16)] = 255;
  const mask = matte(pixels, w, w, 12);
  assert.equal(mask.filter(Boolean).length, 22 * 17);
  assert.equal(mask[w + 1], 0);
  assert.equal(mask[16 * w + 16], 255);
  assert.ok(!matte(new Uint8Array(400), 10, 10, 8).some(Boolean));
});
test("photo sets have five social and five clean marketplace sizes", () => {
  for (const k of ["market", "social"])
    assert.equal(Object.values(formats).filter((v) => v[3] === k).length, 5);
  assert.deepEqual(formats.story.slice(1, 3), [1080, 1920]);
  assert.deepEqual(formats.shopify.slice(1, 3), [2048, 2048]);
});
