import assert from "node:assert/strict";
import test from "node:test";
import { isPending } from "../src/lib/registration.js";

test("pending crew are flagged until an account is linked", () => {
  assert.equal(isPending({ userId: null }), true);
  assert.equal(isPending({ userId: "linked" }), false);
  assert.equal(isPending({ id: "self" }), false);
  assert.equal(isPending(undefined), false);
});

test("an imported placeholder can have a user ID without a login", () => {
  assert.equal(isPending({ userId: "placeholder", registered: false }), true);
  assert.equal(isPending({ userId: "active", registered: true }), false);
});
