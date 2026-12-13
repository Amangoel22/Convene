import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import {
  generateToken,
  hashPassword,
  verifySession,
} from "../src/utils/auth.js";

// In-memory fixture. No external database, storage, or user credentials.
const user = {
  id: "test",
  sessionVersion: 0,
  email: "fixture@example.test",
  passwordHash: await hashPassword("a local test passphrase"),
};
const revoked = new Set();
globalThis.prisma = {
  revokedSession: {
    async findUnique({ where }) {
      return revoked.has(where.id);
    },
    async upsert({ where }) {
      revoked.add(where.id);
    },
    async deleteMany() {},
  },
  user: {
    async findUnique({ select }) {
      if (!select) return { ...user };
      return Object.fromEntries(
        Object.keys(select).map((key) => [key, user[key]]),
      );
    },
    async update({ data }) {
      user.passwordHash = data.passwordHash;
      user.sessionVersion++;
      return user;
    },
    async updateMany() {
      user.sessionVersion++;
      return { count: 1 };
    },
  },
};
const { default: app } = await import("../src/app.js");
const origin =
  process.env.NODE_ENV === "production"
    ? new URL(process.env.CLIENT_URL).origin
    : "http://localhost:5173";
const post = (path) =>
  request(app)
    .post("/api/auth/" + path)
    .set("Origin", origin)
    .set("X-Convene-Request", "1");

test("cookie lifetime, identity, CSRF, password rotation and logout", async () => {
  const res = await post("login")
    .send({ email: user.email, password: "a local test passphrase" })
    .expect(200);
  assert.equal(res.body.token, undefined);
  assert.equal(res.headers["access-control-allow-origin"], origin);
  const raw = res.headers["set-cookie"][0];
  assert.match(raw, /HttpOnly/);
  if (process.env.NODE_ENV === "production") {
    assert.match(raw, /^__Host-convene=/);
    assert.match(raw, /; Secure/);
    await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer " + raw.split(";")[0].split("=")[1])
      .expect(401);
  }
  const cookie = raw.split(";")[0];
  const { claims } = verifySession(cookie.split("=")[1]);
  const seconds = Number(process.env.SESSION_MINUTES ?? 10080) * 60;
  assert.equal(claims.exp - claims.iat, seconds);
  assert.ok(raw.includes(`Max-Age=${seconds};`));
  const me = (value) => request(app).get("/api/auth/me").set("Cookie", value);
  const profile = await me(cookie).expect(200);
  assert.equal(profile.body.user.id, user.id);
  assert.equal(profile.body.user.passwordHash, undefined);
  await request(app).post("/api/auth/logout").set("Cookie", cookie).expect(403);
  const changed = await request(app)
    .patch("/api/auth/password")
    .set("Cookie", cookie)
    .set("X-Convene-Request", "1")
    .send({
      currentPassword: "a local test passphrase",
      newPassword: "A rotated test passphrase!",
    })
    .expect(200);
  await me(cookie).expect(401);
  const fresh = changed.headers["set-cookie"][0].split(";")[0];
  await me(fresh).expect(200);
  await post("logout").set("Cookie", fresh).expect(204);
  await me(fresh).expect(401);
});
test("origin, password and error handling", async (t) => {
  await request(app)
    .get("/health")
    .set("Origin", "https://untrusted.invalid")
    .expect(403);
  await post("register")
    .send({
      name: "Test",
      email: user.email,
      phone: "9876543210",
      password: "short",
    })
    .expect(400);
  t.mock.method(globalThis.prisma.user, "findUnique", async () => {
    throw new Error("private database details");
  });
  const result = await post("login")
    .send({ email: user.email, password: "dummy" })
    .expect(500);
  assert.deepEqual(result.body, { error: "Internal server error." });
});
test("auth attempts are limited across route aliases", async () => {
  for (let i = 0; i < 15; i++)
    await post("login").send({ email: "limited@example.test" }).expect(400);
  await request(app)
    .post("/auth/login")
    .send({ email: "limited@example.test" })
    .expect(429);
});

test("idle time does not end a valid session before the configured expiry", (t) => {
  const lifetime = Number(process.env.SESSION_MINUTES ?? 10080) * 60000;
  const start = Math.floor(Date.now() / 1000) * 1000;
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const token = generateToken({ userId: user.id });
  if (lifetime > 61 * 60000) {
    t.mock.timers.setTime(start + 61 * 60000);
    assert.equal(verifySession(token).claims.userId, user.id);
  }
  t.mock.timers.setTime(start + lifetime - 1);
  assert.equal(verifySession(token).claims.userId, user.id);
  t.mock.timers.setTime(start + lifetime);
  assert.equal(verifySession(token).reason, "expired_session");
  assert.equal(verifySession("invalid").reason, "invalid_session");
});
