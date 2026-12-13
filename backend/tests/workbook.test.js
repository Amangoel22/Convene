import test from "node:test";
import assert from "node:assert/strict";
import {
  createWorkbookBuffer,
  parseParticipantWorkbook,
} from "../src/utils/workbook.js";
const full = {
  Email: "Person@example.test",
  Phone: "9988776655",
  "Participant Name": "Test",
  "Team Name": "One",
  "Team Code": "A",
};
const parse = (rows, headers = Object.keys(full)) =>
  parseParticipantWorkbook(createWorkbookBuffer("Participants", headers, rows));
test("required headers and cells are independently checked", () => {
  for (const field of Object.keys(full)) {
    const row = { ...full };
    delete row[field];
    assert.match(
      parse([row], Object.keys(row)).errors.join(),
      new RegExp(field),
    );
    assert.match(
      parse([full, { ...full, [field]: " " }]).errors.join(),
      new RegExp("Row 3: " + field),
    );
  }
  assert.ok(parse([]).errors.length);
  assert.ok(parse([full, full]).errors.length);
  for (const invalid of [
    { Phone: "11111111111" },
    { Email: "bad" },
    { Phone: "xx9876543210" },
  ])
    assert.ok(parse([{ ...full, ...invalid }]).errors.length);
});
test("reordered columns, unknown data and omitted optional fields", () => {
  const { rows, errors } = parse(
    [{ ...full, Extra: "ignore" }],
    ["Extra", ...Object.keys(full).reverse()],
  );
  assert.deepEqual(errors, []);
  assert.equal(rows[0].email, "person@example.test");
  assert.equal(rows[0].role, "member");
  assert.equal(rows[0].participantStatus, "Unconfirmed");
  assert.ok(!("Extra" in rows[0]));
});

test("Tel Phone is extra data and cannot replace Phone", () => {
  const { Phone, ...rest } = full;
  const extra = { ...rest, "Tel Phone": "9998887776" };
  assert.deepEqual(parse([extra], Object.keys(extra)).errors, [
    "Phone column is required.",
  ]);
  const row = { ...extra, Phone };
  assert.equal(parse([row], Object.keys(row)).rows[0].phone, Phone);
});
