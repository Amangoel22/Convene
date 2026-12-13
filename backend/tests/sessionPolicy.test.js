// API TEST FILE: Covers POST /api/auth/register, POST /api/auth/login, GET /api/auth/me, and PATCH /api/auth/password.

import "dotenv/config";

import { test, after } from "node:test";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { cookieName, generateToken, hashPassword } from "../src/utils/auth.js";

let uniqueCounter = 0;
const createdUserIds = new Set();

function uniqueValue(prefix) {
  uniqueCounter += 1;
  return `${prefix}-${Date.now()}-${uniqueCounter}`;
}

async function createTestUser({
  email = `${uniqueValue("auth")}@example.com`,
  password = "Sample test passphrase!",
  phone = "9876543210",
} = {}) {
  const user = await prisma.user.create({
    data: {
      name: "Auth Test User",
      email,
      phone,
      passwordHash: await hashPassword(password),
    },
  });
  createdUserIds.add(user.id);
  return { user, password };
}

after(async () => {
  if (createdUserIds.size > 0) {
    await prisma.user
      .deleteMany({ where: { id: { in: [...createdUserIds] } } })
      .catch(() => {});
  }

  await prisma.$disconnect();
});

test("registration accepts eight characters and rejects seven or retired passwords", async () => {
  const email = uniqueValue("password") + "@example.test";
  const profile = { name: "Tester", email, phone: "9222222222" };
  for (const password of [
    "A!bc123",
    "Numeric12",
    "987654310",
    "abcdefgh!",
    "Abcdefg ",
    "12345678",
    "password123",
    "A!" + "a".repeat(71),
  ])
    await request(app)
      .post("/api/auth/register")
      .send({ ...profile, password })
      .expect(400);
  const { body } = await request(app)
    .post("/api/auth/register")
    .send({ ...profile, password: "eight-OK" })
    .expect(201);
  createdUserIds.add(body.user.id);
});

test("logging out one browser leaves the second active until global logout", async () => {
  const { user, password } = await createTestUser();
  const login = async () =>
    (
      await request(app)
        .post("/api/auth/login")
        .send({ email: " " + user.email.toUpperCase() + " ", password })
        .expect(200)
    ).headers["set-cookie"][0].split(";")[0];
  const first = await login(),
    second = await login();
  const me = (c) => request(app).get("/api/auth/me").set("Cookie", c);
  const logout = (c, everywhere) =>
    request(app)
      .post("/api/auth/logout")
      .set("Cookie", c)
      .set("X-Convene-Request", "1")
      .send({ everywhere })
      .expect(204);
  await me(first).expect(200);
  await logout(first, false);
  await me(first).expect(401);
  await me(second).expect(200);
  const third = await login();
  await logout(second, true);
  await me(third).expect(401);
});

test("signing out with an older cookie leaves a new login active", async () => {
  const { user, password } = await createTestUser();
  const legacy =
    cookieName +
    "=" +
    generateToken({ userId: user.id, version: user.sessionVersion });
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: user.email, password })
    .expect(200);
  const current = login.headers["set-cookie"][0].split(";")[0];
  const me = (cookie) => request(app).get("/api/auth/me").set("Cookie", cookie);
  await me(legacy).expect(200);
  await request(app)
    .post("/api/auth/logout")
    .set("X-Convene-Request", "1")
    .set("Cookie", legacy)
    .expect(204);
  await me(legacy).expect(401);
  await me(current).expect(200);
});
