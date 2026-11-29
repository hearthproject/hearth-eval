import test from "node:test";
import assert from "node:assert/strict";
import { page } from "./paginate.mjs";

test("returns the requested page size", () => {
  assert.deepEqual(page([1, 2, 3, 4], 3), [1, 2, 3]);
});

test("returns all items when size is larger than the list", () => {
  assert.deepEqual(page([1, 2], 5), [1, 2]);
});

test("keeps an empty list empty", () => {
  assert.deepEqual(page([], 3), []);
});

test("does not mutate the input", () => {
  const items = [1, 2, 3];
  page(items, 2);
  assert.deepEqual(items, [1, 2, 3]);
});
