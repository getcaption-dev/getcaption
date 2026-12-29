import test from "node:test";
import assert from "node:assert/strict";
import { lightPixels } from "../lib/scene-light.mjs";

function sample() {
  const data = new Uint8ClampedArray(80 * 80 * 4);
  for (let y = 2; y < 78; y++)
    for (let x = 8; x < 72; x++)
      data.set([166, 150, 184, 255], 4 * (y * 80 + x));
  return data;
}
const room = [125, 97, 153];
const idx = (x, y = 40) => 4 * (y * 80 + x);
test("source reduction is independent of the next key and preserves fine print", () => {
  const a = sample();
  for (let y = 2; y < 78; y++)
    for (let x = 8; x < 72; x++)
      for (let k = 0; k < 3; k++) a[idx(x, y) + k] += 40 - x;
  a.set([6, 6, 6, 255], idx(16));
  const b = a.slice();
  lightPixels(a, 80, 80, room, 1, 0, 100);
  lightPixels(b, 80, 80, [244, 224, 221], -1, 0, 100, "metal");
  assert.deepEqual(a, b);
  assert.equal(a[idx(16)], 6);
  assert.ok(a[idx(22)] >= 166 + 40 - 22);
  assert.ok(Math.abs(a[idx(22)] - a[idx(57)]) < 5);
});
test("the three surface finishes have different highlight profiles", () => {
  const profiles = ["metal", "gloss", "matte"].map((finish) => {
    const a = sample();
    lightPixels(a, 80, 80, room, 1, 65, 100, finish);
    return a[idx(25)];
  });
  assert.equal(new Set(profiles).size, 3);
});
test("scene light keeps the mask, protects ink and allows exact bypass", () => {
  const src = sample(),
    pixels = src.slice();
  lightPixels(pixels, 80, 80, room, 1, 0);
  assert.deepEqual(pixels, src);
  pixels.set([0, 0, 0, 255], idx(18));
  pixels.set([255, 255, 255, 255], idx(57));
  lightPixels(pixels, 80, 80, room, 1, 100);
  for (let i = 0; i < pixels.length; i += 4) {
    assert.equal(pixels[i + 3], src[i + 3]);
    if (!src[i + 3]) assert.equal(pixels[i] + pixels[i + 1] + pixels[i + 2], 0);
  }
  assert.deepEqual([...pixels.slice(idx(18), idx(18) + 3)], [0, 0, 0]);
  assert.deepEqual([...pixels.slice(idx(57), idx(57) + 3)], [255, 255, 255]);
});
test("changing the key swaps lit and shaded sides without flipping metadata or pixels", () => {
  const a = sample(),
    b = sample();
  lightPixels(a, 80, 80, room, 1, 65);
  lightPixels(b, 80, 80, room, -1, 65);
  assert.ok(a[idx(22)] > a[idx(57)] + 20);
  assert.equal(a[idx(22)], b[idx(57)]);
  assert.equal(a[idx(57)], b[idx(22)]);
  assert.ok(a[idx(57) + 2] > a[idx(57)] && a[idx(57)] > a[idx(57) + 1]);
});
test("a strong pre-existing gradient can be reversed with a new key", () => {
  const a = sample();
  for (let y = 2; y < 78; y++)
    for (let x = 8; x < 72; x++)
      for (let k = 0; k < 3; k++) a[idx(x, y) + k] += 40 - x;
  lightPixels(a, 80, 80, room, -1, 100);
  assert.ok(a[idx(57)] > a[idx(22)]);
});
test("the lit foot keeps its brightness above a narrow contact shadow", () => {
  const w = 100,
    h = 200;
  const offset = (x, y) => 4 * (y * w + x);
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const inset = y < 40 ? 45 : Math.floor((y - 40) / 16);
    for (let x = inset; x < w - inset; x++) {
      const value = 210 - x * 0.8 - (y > 190 ? 22 : 0);
      pixels.set([value, value, value, 255], offset(x, y));
    }
  }
  const neutral = pixels.slice(),
    lit = pixels.slice(),
    reversed = pixels.slice();
  lightPixels(neutral, w, h, room, -1, 0, 100);
  lightPixels(lit, w, h, room, -1, 65, 100);
  lightPixels(reversed, w, h, room, 1, 65, 100);
  assert.ok(neutral[offset(80, 195)] >= neutral[offset(80, 170)] - 10);
  assert.ok(lit[offset(80, 195)] >= lit[offset(80, 170)] - 10);
  assert.ok(lit[offset(80, 195)] > lit[offset(80, 199)] + 5);
  assert.ok(lit[offset(80, 195)] > reversed[offset(80, 195)] + 50);
});
