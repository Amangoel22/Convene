import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

import { generateToken } from "../src/utils/auth.js";

test("issue workflow honours event access and preserves each final outcome", async (t) => {
  const prisma = {
    revokedSession: { async findUnique() { return null; } },
    user: { findUnique() {} },
    eventMembership: { findUnique() {} },
    orgAccess: { findUnique() {} },
    issue: { create() {}, findFirst() {}, update() {} },
  };
  globalThis.prisma = prisma;
  t.after(() => {
    delete globalThis.prisma;
  });
  const { default: router } = await import("../src/routes/issueRoutes.js");
  const app = express().use(express.json()).use(router);
  const token = generateToken({ userId: "user" });
  const auth = "Bearer " + token;
  let record;
  let accessLevel = "lead";
  t.mock.method(prisma.user, "findUnique", async () => ({
    id: "user",
    sessionVersion: 0,
  }));
  t.mock.method(prisma.eventMembership, "findUnique", async () => ({
    role: "organizer",
  }));
  t.mock.method(prisma.orgAccess, "findUnique", async () => ({ accessLevel }));
  t.mock.method(
    prisma.issue,
    "create",
    async ({ data }) => (record = { id: "report", ...data }),
  );
  t.mock.method(prisma.issue, "findFirst", async ({ where }) =>
    where.id && where.eventId === record?.eventId ? record : null,
  );
  t.mock.method(prisma.issue, "update", async ({ where, data }) => {
    assert.equal(where.eventId, record.eventId);
    assert.equal(where.status, record.status);
    return (record = { ...record, ...data });
  });
  const report = () =>
    request(app)
      .post("/event/issues")
      .set("Authorization", auth)
      .send({ priority: "Low", title: "Missing badges", status: "Closed" })
      .expect(201);
  const change = (status, feedback, event = "event") =>
    request(app)
      .patch("/" + event + "/issues/report/status")
      .set("Authorization", auth)
      .send({ status, feedback });
  await report();
  assert.equal(record.status, "Open");
  accessLevel = "member";
  await change("In_Progress").expect(403);
  accessLevel = "lead";
  await change("In_Progress", null, "other").expect(404);
  await change("In_Progress").expect(200);
  assert.equal(record.status, "In_Progress");
  await change("Closed", " ").expect(400);
  await change("Closed", " Duplicate ").expect(200);
  assert.equal(record.status, "Closed");
  assert.equal(record.mandatoryResolutionFeedback, "Duplicate");
  await change("Resolved", "changed").expect(409);
  await report();
  await change("Resolved", "Badges delivered").expect(200);
  assert.equal(record.status, "Resolved");
  assert.ok(record.resolvedAt);
});
