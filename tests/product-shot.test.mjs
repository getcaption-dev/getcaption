import test from "node:test";
import assert from "node:assert/strict";
import { matte, formats } from "../lib/product-shot.mjs";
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
