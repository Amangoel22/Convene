// API TEST FILE: Covers POST /api/auth/register, POST /api/auth/login, GET /api/auth/me, and PATCH /api/auth/password.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { generateToken, hashPassword } from "../src/utils/auth.js";

let uniqueCounter = 0;
const createdUserIds = new Set();
const createdEventIds = new Set();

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

async function createTestEventWithInvite({
  invitedEmail = uniqueValue("invited") + "@example.com",
  invitePhone = "9876543210",
  accessLevel = "member",
  linkedUserId = null,
} = {}) {
  const event = await prisma.event.create({
    data: {
      name: uniqueValue("Auth Test Event"),
      type: "Conference",
      startDate: new Date("2030-01-01T00:00:00.000Z"),
      endDate: new Date("2030-01-01T00:00:00.000Z"),
      startTime: "09:00",
      endTime: "17:00",
    },
  });
  createdEventIds.add(event.id);

  const team = await prisma.orgTeam.create({
    data: { eventId: event.id, name: uniqueValue("Auth Test Team") },
  });

  const member = await prisma.orgMember.create({
    data: {
      eventId: event.id,
      orgTeamId: team.id,
      inviteKey: uniqueValue("INVITE").slice(-10).toUpperCase(),
      name: "Invited Auth User",
      phone: invitePhone,
      invitedEmail,
      accessLevel,
      userId: linkedUserId,
    },
  });

  return { event, team, member };
}

// API: POST /api/auth/register — checks immediate event access with the registration cookie.
test("valid user can register", async () => {
  const email = `${uniqueValue("register")}@example.com`;
  const response = await request(app).post("/api/auth/register").send({
    name: "New Auth User",
    email,
    password: "Sample test passphrase!",
    phone: "(987) 654-3210",
  });

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.user.email, email);
  assert.equal(response.body.user.phone, "9876543210");
  assert.ok(response.body.user.id);
  assert.match(response.headers["set-cookie"][0], /HttpOnly/);
  assert.equal(response.body.token, undefined);
  assert.equal(response.body.user.passwordHash, undefined);
  createdUserIds.add(response.body.user.id);
  assert.equal(response.body.user.sessionVersion, undefined);
  await request(app)
    .get("/api/events")
    .set("Cookie", response.headers["set-cookie"][0].split(";")[0])
    .expect(200);
});

// API: POST /api/auth/register — rejects requests missing required fields.
test("registration rejects missing required fields", async () => {
  const response = await request(app).post("/api/auth/register").send({});
  assert.equal(response.statusCode, 400);
  assert.ok(response.body.error);
});

// API: POST /api/auth/register — rejects phone numbers that do not contain ten digits.
test("registration rejects an invalid phone number", async () => {
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Invalid Phone User",
      email: `${uniqueValue("invalid-phone")}@example.com`,
      password: "Sample test passphrase!",
      phone: "12345",
    });

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.error,
    "Phone number must contain exactly 10 digits.",
  );
});

// API: POST /api/auth/register — rejects an email that already belongs to a user.
test("registration rejects a duplicate email", async () => {
  const { user } = await createTestUser();
  const response = await request(app).post("/api/auth/register").send({
    name: "Duplicate User",
    email: user.email,
    password: "Sample test passphrase!",
    phone: "9876543211",
  });

  assert.equal(response.statusCode, 409);
  assert.ok(response.body.error);
});

// API: POST /api/auth/register — rejects an invite key that does not exist.
test("registration rejects an invalid invite key", async () => {
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Invalid Invite User",
      email: `${uniqueValue("invalid-invite")}@example.com`,
      password: "Sample test passphrase!",
      phone: "9876543210",
      inviteKey: "NOTREAL1",
    });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "Invalid event invite key.");
});

// API: POST /api/auth/register — rejects an invite when the phone does not match.
test("registration rejects an invite phone mismatch", async () => {
  const { member } = await createTestEventWithInvite();
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Mismatched Invite User",
      email: `${uniqueValue("invite-mismatch")}@example.com`,
      password: "Sample test passphrase!",
      phone: "9876543211",
      inviteKey: member.inviteKey,
    });

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.error,
    "Phone number does not match the invited team member.",
  );
});

// API: POST /api/auth/register — links a valid invite to the new user and event membership.
test("registration accepts a valid invite", async () => {
  const { event, member } = await createTestEventWithInvite({
    accessLevel: "lead",
  });
  const email = member.invitedEmail;
  const response = await request(app).post("/api/auth/register").send({
    name: "Valid Invite User",
    email,
    password: "Sample test passphrase!",
    phone: "9876543210",
    inviteKey: member.inviteKey,
  });

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.pendingInvite, true);
  assert.match(response.headers["set-cookie"][0], /HttpOnly/);
  assert.equal(response.body.token, undefined);
  createdUserIds.add(response.body.user.id);

  await approveRequest(event, response.body.user);
  const membership = await prisma.eventMembership.findUnique({
    where: {
      unique_event_user: {
        eventId: event.id,
        userId: response.body.user.id,
      },
    },
  });
  assert.equal(membership.role, "organizer");
});

test("an invited crew member can open the organizing workspace without lead access", async () => {
  const { event, member } = await createTestEventWithInvite();
  const { body, headers } = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Crew Member",
      email: member.invitedEmail,
      password: "Sample test passphrase!",
      phone: member.phone,
      inviteKey: member.inviteKey,
    })
    .expect(201);
  createdUserIds.add(body.user.id);
  const auth = headers["set-cookie"][0].split(";")[0];
  const get = (path) =>
    request(app).get(path).set("Cookie", auth).set("X-Convene-Request", "1");
  await approveRequest(event, body.user);
  const list = await get("/api/events").expect(200);
  assert.equal(list.body.events[0].isOrganizingTeam, true);
  assert.equal(list.body.events[0].accessLevel, "member");
  const detail = await get(`/api/events/${event.id}`).expect(200);
  assert.deepEqual(detail.body.event.participants, []);
  await get(`/api/participants/${event.id}/participants`).expect(200);
  const directory = await get(
    `/api/events/${event.id}/organizing-teams`,
  ).expect(200);
  assert.equal(JSON.stringify(directory.body).includes("inviteKey"), false);
  await get(`/api/events/${event.id}/tasks`).expect(200);
  await get(`/api/events/${event.id}/duties`).expect(200);
  await request(app)
    .post(`/api/events/${event.id}/organizing-teams`)
    .set("Cookie", auth)
    .set("X-Convene-Request", "1")
    .send({ name: "Lead only" })
    .expect(403);

  await prisma.orgAccess.deleteMany({ where: { eventId: event.id } });
  await get(`/api/participants/${event.id}/participants`).expect(403);
});

// API: POST /api/auth/register — rejects an invite that has already been used.
test("registration rejects an already-used invite key", async () => {
  const { user } = await createTestUser();
  const { member } = await createTestEventWithInvite({
    linkedUserId: user.id,
  });
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Used Invite User",
      email: `${uniqueValue("used-invite")}@example.com`,
      password: "Sample test passphrase!",
      phone: "9876543210",
      inviteKey: member.inviteKey,
    });

  assert.equal(response.statusCode, 409);
  assert.equal(
    response.body.error,
    "This event invite key has already been used.",
  );
});

// API: POST /api/auth/login — authenticates a valid user and returns a token.
test("valid user can log in", async () => {
  const password = "Sample test passphrase!";
  const { user } = await createTestUser({ password });
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email: user.email, password });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.user.email, user.email);
  assert.match(response.headers["set-cookie"][0], /HttpOnly/);
  assert.equal(response.body.token, undefined);
  assert.equal(response.body.user.passwordHash, undefined);
});

// API: POST /api/auth/login — rejects a login for a user that does not exist.
test("nonexistent user cannot log in", async () => {
  const response = await request(app)
    .post("/api/auth/login")
    .send({
      email: `${uniqueValue("missing-user")}@example.com`,
      password: "wrongpassword",
    });

  assert.equal(response.statusCode, 401);
  assert.equal(response.body.error, "Invalid credentials.");
});

// API: POST /api/auth/login — rejects a valid user when the password is incorrect.
test("valid user cannot log in with the wrong password", async () => {
  const { user } = await createTestUser({ password: "correctpassword" });
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email: user.email, password: "wrongpassword" });

  assert.equal(response.statusCode, 401);
  assert.equal(response.body.error, "Invalid credentials.");
});

// API: POST /api/auth/login — rejects a request with no email or password.
test("login rejects missing credentials", async () => {
  const response = await request(app).post("/api/auth/login").send({});
  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "Email and password are required fields.");
});

// API: POST /api/auth/login — rejects a request with only an email.
test("login rejects a missing password", async () => {
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email: `${uniqueValue("missing-password")}@example.com` });
  assert.equal(response.statusCode, 400);
  assert.ok(response.body.error);
});

// API: POST /api/auth/login — rejects a request with only a password.
test("login rejects a missing email", async () => {
  const response = await request(app)
    .post("/api/auth/login")
    .send({ password: "Sample test passphrase!" });
  assert.equal(response.statusCode, 400);
  assert.ok(response.body.error);
});

// API: GET /api/auth/me — rejects requests without an authentication token.
test("profile request rejects a missing token", async () => {
  const response = await request(app).get("/api/auth/me");
  assert.equal(response.statusCode, 401);
  assert.ok(response.body.error);
});

// API: GET /api/auth/me — rejects malformed or expired authentication tokens.
test("profile request rejects an invalid token", async () => {
  const response = await request(app)
    .get("/api/auth/me")
    .set("Authorization", "Bearer not-a-real-token");
  assert.equal(response.statusCode, 401);
  assert.equal(response.body.error, "Invalid or expired authentication token.");
});

// API: GET /api/auth/me — rejects a valid token for a user that no longer exists.
test("profile request rejects a token for a missing user", async () => {
  const token = generateToken({ userId: randomUUID() });
  const response = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${token}`);

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.error, "User account not found.");
});

// API: GET /api/auth/me — returns the authenticated user's safe profile.
test("profile request returns the authenticated user", async () => {
  const { user } = await createTestUser();
  const token = generateToken({ userId: user.id });
  const response = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${token}`);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.user.id, user.id);
  assert.equal(response.body.user.email, user.email);
  assert.equal(response.body.user.passwordHash, undefined);
});

// API: PATCH /api/auth/password — rejects a password change without both passwords.
test("password change rejects missing passwords", async () => {
  const { user } = await createTestUser();
  const token = generateToken({ userId: user.id });
  const response = await request(app)
    .patch("/api/auth/password")
    .set("Authorization", `Bearer ${token}`)
    .send({});

  assert.equal(response.statusCode, 400);
  assert.ok(response.body.error);
});

// API: PATCH /api/auth/password — rejects a new password shorter than eight characters.
test("password change rejects a short new password", async () => {
  const { user } = await createTestUser({ password: "oldpassword" });
  const token = generateToken({ userId: user.id });
  const response = await request(app)
    .patch("/api/auth/password")
    .set("Authorization", `Bearer ${token}`)
    .send({ currentPassword: "oldpassword", newPassword: "short" });

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.error,
    "Use at least 8 characters with an uppercase letter and a special character (maximum 72 UTF-8 bytes).",
  );
});

// API: PATCH /api/auth/password — rejects an incorrect current password.
test("password change rejects an incorrect current password", async () => {
  const { user } = await createTestUser({ password: "oldpassword" });
  const token = generateToken({ userId: user.id });
  const response = await request(app)
    .patch("/api/auth/password")
    .set("Authorization", `Bearer ${token}`)
    .send({
      currentPassword: "wrongpassword",
      newPassword: "Updated test passphrase!",
    });

  assert.equal(response.statusCode, 401);
  assert.equal(response.body.error, "Current password is incorrect.");
});

// API: PATCH /api/auth/password — changes the password when credentials are valid.
test("password change succeeds with valid credentials", async () => {
  const oldPassword = "oldpassword";
  const newPassword = "Updated test passphrase!";
  const { user } = await createTestUser({ password: oldPassword });
  const token = generateToken({ userId: user.id });
  const response = await request(app)
    .patch("/api/auth/password")
    .set("Authorization", `Bearer ${token}`)
    .send({ currentPassword: oldPassword, newPassword });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.message, "Password changed successfully.");

  const loginResponse = await request(app)
    .post("/api/auth/login")
    .send({ email: user.email, password: newPassword });
  assert.equal(loginResponse.statusCode, 200);
  assert.match(loginResponse.headers["set-cookie"][0], /HttpOnly/);
  assert.equal(loginResponse.body.token, undefined);
});

after(async () => {
  for (const eventId of createdEventIds) {
    await prisma.event.delete({ where: { id: eventId } }).catch(() => {});
  }

  if (createdUserIds.size > 0) {
    await prisma.user
      .deleteMany({ where: { id: { in: [...createdUserIds] } } })
      .catch(() => {});
  }

  await prisma.$disconnect();
});

function join(user, inviteKey, extra = {}) {
  return request(app)
    .post("/api/auth/join")
    .set("Authorization", "Bearer " + generateToken({ userId: user.id }))
    .send({ inviteKey, ...extra });
}

test("joining needs authentication, a valid key and the stored account phone", async () => {
  const { user } = await createTestUser();
  const { member } = await createTestEventWithInvite({
    invitePhone: "8888888888",
  });
  await request(app)
    .post("/api/auth/join")
    .send({ inviteKey: member.inviteKey })
    .expect(401);
  await request(app)
    .post("/api/auth/login")
    .send({ email: user.email, password: "wrong", inviteKey: member.inviteKey })
    .expect(401);
  for (const key of ["", null, "BADKEY", member.inviteKey])
    await join(user, key, { phone: member.phone }).expect(400);
  const missing = await createTestEventWithInvite({ invitePhone: null });
  await join(user, missing.member.inviteKey).expect(400);
  assert.equal(
    await prisma.eventMembership.count({ where: { userId: user.id } }),
    0,
  );
});

test("a failed invite claim rolls back registration", async () => {
  const email = uniqueValue("rollback") + "@example.test";
  const { member } = await createTestEventWithInvite({ invitePhone: null });
  await request(app)
    .post("/api/auth/register")
    .send({
      name: "Test",
      email,
      phone: "9000000000",
      password: "Sample test passphrase!",
      inviteKey: member.inviteKey,
    })
    .expect(400);
  assert.equal(await prisma.user.findUnique({ where: { email } }), null);
});

const bearer = (user) => "Bearer " + generateToken({ userId: user.id });
async function leadFor(event) {
  const { user } = await createTestUser();
  await prisma.eventMembership.create({
    data: { userId: user.id, eventId: event.id, role: "organizer" },
  });
  await prisma.orgAccess.create({
    data: { userId: user.id, eventId: event.id, accessLevel: "lead" },
  });
  return user;
}
const review = (event, lead, id, code, decision = "approve") =>
  request(app)
    .post(`/api/events/${event.id}/join-requests/${id}`)
    .set("Authorization", bearer(lead))
    .send({ decision, code });
async function pendingFor(event, user, lead) {
  const inbox = await request(app)
    .get(`/api/events/${event.id}/organizing-teams`)
    .set("Authorization", bearer(lead))
    .expect(200);
  const applicant = await request(app)
    .get("/api/auth/join")
    .set("Authorization", bearer(user))
    .expect(200);
  const code = applicant.body.requests.find((r) => r.event === event.name).code;
  assert.ok(!JSON.stringify(inbox.body).includes(code));
  return { id: inbox.body.requests[0].id, code };
}
async function approveRequest(event, user) {
  const lead = await leadFor(event);
  const { id, code } = await pendingFor(event, user, lead);
  await request(app)
    .get(`/api/events/${event.id}`)
    .set("Authorization", bearer(user))
    .expect(403);
  await review(event, lead, id, "wrong").expect(400);
  await review(event, lead, id, code).expect(200);
  await review(event, lead, id, code).expect(404);
}

test("existing account gets access only in the approved event and cannot reuse a key", async () => {
  const { user } = await createTestUser();
  const a = await createTestEventWithInvite({ invitedEmail: user.email }),
    b = await createTestEventWithInvite({ invitedEmail: user.email });
  await join(user, a.member.inviteKey.toLowerCase(), {
    eventId: b.event.id,
    accessLevel: "lead",
  }).expect(202);
  await join(user, a.member.inviteKey).expect(202);
  const lead = await leadFor(a.event),
    other = await leadFor(b.event);
  const { id, code } = await pendingFor(a.event, user, lead);
  await review(b.event, other, id, code).expect(404);
  await review(a.event, user, id, code).expect(403);
  await review(a.event, lead, id, code).expect(200);
  await join(user, a.member.inviteKey).expect(400);
  const events = await request(app)
    .get("/api/events")
    .set("Authorization", bearer(user))
    .expect(200);
  assert.deepEqual(
    events.body.events.map((e) => [e.id, e.accessLevel]),
    [[a.event.id, "member"]],
  );
  await join(user, b.member.inviteKey).expect(202);
  const next = await pendingFor(b.event, user, other);
  await review(b.event, other, next.id, next.code).expect(200);
  assert.equal(await prisma.orgAccess.count({ where: { userId: user.id } }), 2);
});

test("concurrent claims stay pending until approval, rejection rotates the key", async () => {
  const accounts = await Promise.all([createTestUser(), createTestUser()]);
  const { event, member } = await createTestEventWithInvite({
    invitedEmail: accounts[0].user.email,
  });
  const results = await Promise.all(
    accounts.map((a) => join(a.user, member.inviteKey)),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [202, 400]);
  const winner = accounts[results.findIndex((r) => r.status === 202)].user;
  const lead = await leadFor(event);
  const { id, code } = await pendingFor(event, winner, lead);
  await review(event, lead, id, null, "reject").expect(200);
  await review(event, lead, id, code).expect(404);
  await join(winner, member.inviteKey).expect(400);
  assert.equal(
    await prisma.eventMembership.count({ where: { eventId: event.id } }),
    1,
  );
});

test("expired or regenerated requests cannot be approved", async () => {
  const { user } = await createTestUser();
  const { event, team, member } = await createTestEventWithInvite({
    invitedEmail: user.email,
  });
  const lead = await leadFor(event);
  await join(user, member.inviteKey).expect(202);
  const first = await pendingFor(event, user, lead);
  await prisma.eventJoinRequest.update({
    where: { id: first.id },
    data: { expiresAt: new Date(0) },
  });
  await review(event, lead, first.id, first.code).expect(404);
  await join(user, member.inviteKey).expect(202);
  const second = await pendingFor(event, user, lead);
  await request(app)
    .patch(
      `/api/events/${event.id}/organizing-teams/${team.id}/members/${member.id}/key`,
    )
    .set("Authorization", bearer(lead))
    .expect(200);
  await review(event, lead, second.id, second.code).expect(404);
});

test("invited email is checked at request and approval and pending contacts can be corrected", async () => {
  const { user } = await createTestUser();
  const { event, member, team } = await createTestEventWithInvite();
  const lead = await leadFor(event);
  const path = `/api/events/${event.id}/organizing-teams/${team.id}/members/${member.id}`;
  await join(user, member.inviteKey, { email: member.invitedEmail }).expect(
    400,
  );
  const changed = await request(app)
    .patch(path)
    .set("Authorization", bearer(lead))
    .send({
      name: member.name,
      email: " " + user.email.toUpperCase() + " ",
      phone: member.phone,
      role: "co-leader",
    })
    .expect(200);
  const key = changed.body.member.inviteKey;
  assert.notEqual(key, member.inviteKey);
  await join(user, key).expect(202);
  const { id, code } = await pendingFor(event, user, lead);
  await prisma.orgMember.update({
    where: { id: member.id },
    data: { invitedEmail: "other@example.test" },
  });
  await review(event, lead, id, code).expect(400);
});
