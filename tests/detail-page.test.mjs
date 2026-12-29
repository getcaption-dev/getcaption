import test from "node:test";
import assert from "node:assert/strict";
import { wrap } from "../lib/detail-page.mjs";
test("detail-page wrapping handles hard breaks, Korean and emoji", () => {
  const measure = (s) => Array.from(new Intl.Segmenter().segment(s)).length;
  assert.deepEqual(wrap(" a b\n가나다라마\n🌻👩‍💻XYZ", 3, measure), [
    "a b",
    "가나다",
    "라마",
    "🌻👩‍💻X",
    "YZ",
  ]);
  assert.deepEqual(wrap("   ", 3, measure), []);
});
