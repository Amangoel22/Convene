import test from "node:test";
import assert from "node:assert/strict";
import { initials, roster, validPassword } from "../src/lib/identity.js";
test("initials come from the signed-in name", () => {
  assert.equal(initials("  priya  Singh "), "PS");
  assert.equal(initials("Lee"), "L");
  assert.equal(initials(null), "?");
});
test("team positions sort stably without changing account permissions", () => {
  const people = [
    { role: "member", accessLevel: "lead" },
    { role: "co-leader" },
    { role: "leader" },
    { role: "member" },
  ];
  const sorted = roster(people.map((m, id) => ({ ...m, id })));
  assert.deepEqual(
    sorted.map((m) => m.id),
    [2, 1, 0, 3],
  );
  assert.equal(sorted[2].accessLevel, "lead");
  assert.equal(roster([{ role: "co-leader" }])[0].role, "co-leader");
});
test("password rules reject digits alone, whitespace as a symbol, and overlong UTF-8", () => {
  for (const bad of [
    "987654310",
    "Noupper1",
    "lower123!",
    "Upper 123",
    "Short1!",
    "A!" + "é".repeat(36),
  ])
    assert.equal(validPassword(bad), false);
  for (const good of [
    "Upper12!",
    "Longer than fifteen!",
    "A!" + "é".repeat(35),
  ])
    assert.equal(validPassword(good), true);
});
