// API TEST FILE: Covers organizing-team list/create/member/key/update/delete endpoints.

import "dotenv/config";
import { randomUUID } from "node:crypto";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { generateToken, hashPassword } from "../src/utils/auth.js";

let sequence = 0;
const userIds = new Set();
const eventIds = new Set();

function unique(prefix) {
  sequence += 1;
  return `${prefix}-${Date.now()}-${sequence}`;
}

async function user() {
  const record = await prisma.user.create({
    data: {
      name: "Team Test User",
      email: `${unique("teams")}@example.com`,
      phone: "9876543210",
      passwordHash: await hashPassword("password123"),
    },
  });
  userIds.add(record.id);
  return { user: record, token: generateToken({ userId: record.id }) };
}

async function eventWithUser({
  userId,
  role = "organizer",
  accessLevel = "lead",
} = {}) {
  const event = await prisma.event.create({
    data: {
      name: unique("Team Event"),
      type: "Conference",
      startDate: new Date("2030-01-01"),
      endDate: new Date("2030-01-01"),
      startTime: "09:00",
      endTime: "17:00",
      memberships: userId ? { create: { userId, role } } : undefined,
      orgAccess: userId ? { create: { userId, accessLevel } } : undefined,
    },
  });
  eventIds.add(event.id);
  return event;
}

async function team(eventId) {
  return prisma.orgTeam.create({
    data: { eventId, name: unique("Existing Team"), description: "Operations" },
  });
}

// API: GET /api/events/:eventId/organizing-teams — requires authentication.
test("team list rejects unauthenticated requests", async () => {
  const event = await eventWithUser();
  const response = await request(app).get(
    `/api/events/${event.id}/organizing-teams`,
  );
  assert.equal(response.statusCode, 401);
});

test("an access row without a linked crew profile does not grant an attendee team access", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({
    userId: member.id,
    role: "participant",
    accessLevel: "member",
  });
  const response = await request(app)
    .get(`/api/events/${event.id}/organizing-teams`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(response.statusCode, 403);
});

// API: POST /api/events/:eventId/organizing-teams — requires lead access.
test("team creation rejects a non-lead organizer", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({
    userId: member.id,
    accessLevel: "member",
  });
  const response = await request(app)
    .post(`/api/events/${event.id}/organizing-teams`)
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Tech" });
  assert.equal(response.statusCode, 403);
  assert.equal(
    response.body.error,
    "Access denied. Organizing lead access is required.",
  );
});

// API: POST /api/events/:eventId/organizing-teams — validates a team name.
test("team creation rejects a blank name", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({ userId: member.id });
  const response = await request(app)
    .post(`/api/events/${event.id}/organizing-teams`)
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "   " });
  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "Team name is required.");
});

// API: POST /api/events/:eventId/organizing-teams — validates member phone numbers.
test("team creation rejects an invalid member phone", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({ userId: member.id });
  const response = await request(app)
    .post(`/api/events/${event.id}/organizing-teams`)
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Tech", members: [{ name: "Alex", phone: "123" }] });
  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.error,
    "Every added member must have a 10-digit phone number.",
  );
});

// API: POST /api/events/:eventId/organizing-teams — creates a team and linked member.
test("team creation trims fields and creates members", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({ userId: member.id });
  const response = await request(app)
    .post(`/api/events/${event.id}/organizing-teams`)
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "  Tech  ",
      description: "  Setup  ",
      members: [
        {
          name: "  Alex  ",
          phone: "9876543211",
          userId: member.id,
          accessLevel: "lead",
        },
      ],
    });
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.team.name, "Tech");
  assert.equal(response.body.team.description, "Setup");
  assert.equal(response.body.team.members[0].name, "Alex");
});

// API: POST /api/events/:eventId/organizing-teams/:teamId/members — validates member input.
test("adding a team member validates name and phone", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({ userId: member.id });
  const target = await team(event.id);
  const response = await request(app)
    .post(`/api/events/${event.id}/organizing-teams/${target.id}/members`)
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "", phone: "bad" });
  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "Member name is required.");
});

// API: PATCH /api/events/:eventId/organizing-teams/:teamId/members/:memberId/key — returns 404 for wrong team.
test("invite-key regeneration rejects a missing member", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({ userId: member.id });
  const target = await team(event.id);
  const response = await request(app)
    .patch(
      `/api/events/${event.id}/organizing-teams/${target.id}/members/${randomUUID()}/key`,
    )
    .set("Authorization", `Bearer ${token}`);
  assert.equal(response.statusCode, 404);
  assert.equal(response.body.error, "Team member not found.");
});

// API: DELETE /api/events/:eventId/organizing-teams/:teamId/members/:memberId — returns 404 for wrong event/team.
test("member deletion rejects a missing member", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({ userId: member.id });
  const target = await team(event.id);
  const response = await request(app)
    .delete(
      `/api/events/${event.id}/organizing-teams/${target.id}/members/${randomUUID()}`,
    )
    .set("Authorization", `Bearer ${token}`);
  assert.equal(response.statusCode, 404);
  assert.equal(response.body.error, "Team member not found.");
});

test("a crew edit, move, access change or removal stays within the selected event", async () => {
  const { user: lead, token } = await user();
  const { user: crew } = await user();
  const first = await eventWithUser({ userId: lead.id });
  const second = await eventWithUser({ userId: lead.id });
  const teamA = await team(first.id);
  const teamB = await team(second.id);
  const target = await team(second.id);
  const url = (group) =>
    `/api/events/${group.eventId}/organizing-teams/${group.id}/members`;
  const auth = `Bearer ${token}`;
  const profile = {
    name: "Staff",
    phone: "9876543210",
    userId: crew.id,
    accessLevel: "member",
  };
  const add = (group) =>
    request(app)
      .post(url(group))
      .set("Authorization", auth)
      .send(profile)
      .expect(201);
  const a = (await add(teamA)).body.member;
  const b = (await add(teamB)).body.member;
  const beforeA = await prisma.orgMember.findUnique({ where: { id: a.id } });
  const edit = (group, id, orgTeamId) =>
    request(app)
      .patch(`${url(group)}/${id}`)
      .set("Authorization", auth)
      .send({
        ...profile,
        orgTeamId,
        name: "Second event lead",
        phone: "9123456789",
        accessLevel: "lead",
      });
  await edit(teamB, a.id, teamB.id).expect(404);
  await edit(teamB, b.id, teamA.id).expect(400);
  await edit(teamB, b.id, target.id).expect(200);
  const moved = await prisma.orgMember.findUnique({ where: { id: b.id } });
  assert.equal(moved.name, "Second event lead");
  assert.equal(moved.orgTeamId, target.id);
  const access = (eventId) =>
    prisma.orgAccess.findFirst({ where: { eventId, userId: crew.id } });
  assert.equal((await access(second.id)).accessLevel, "lead");
  await request(app)
    .delete(`${url(target)}/${a.id}`)
    .set("Authorization", auth)
    .expect(404);
  await request(app)
    .delete(`${url(target)}/${b.id}`)
    .set("Authorization", auth)
    .expect(200);
  assert.deepEqual(
    await prisma.orgMember.findUnique({ where: { id: a.id } }),
    beforeA,
  );
  assert.equal((await access(first.id)).accessLevel, "member");
  assert.equal(await access(second.id), null);
  const removedMembership = await prisma.eventMembership.findUnique({
    where: { unique_event_user: { eventId: second.id, userId: crew.id } },
  });
  assert.equal(removedMembership, null);
  assert.deepEqual(
    await prisma.user.findUnique({ where: { id: crew.id } }),
    crew,
  );
});

test("removing an organizer preserves their separate attendee registration", async () => {
  const { user: lead, token } = await user();
  const { user: crew } = await user();
  const event = await eventWithUser({ userId: lead.id });
  const group = await team(event.id);
  const url = `/api/events/${event.id}/organizing-teams/${group.id}/members`;
  const auth = `Bearer ${token}`;
  const added = await request(app)
    .post(url)
    .set("Authorization", auth)
    .send({
      name: "Crew",
      phone: "9123456789",
      userId: crew.id,
      accessLevel: "lead",
    })
    .expect(201);
  const registration = await prisma.eventParticipant.create({
    data: { eventId: event.id, userId: crew.id, qrToken: randomUUID() },
  });

  await request(app)
    .delete(`${url}/${added.body.member.id}`)
    .set("Authorization", auth)
    .expect(200);

  const key = { eventId: event.id, userId: crew.id };
  const membership = await prisma.eventMembership.findUnique({
    where: { unique_event_user: key },
  });
  assert.equal(membership.role, "participant");
  assert.equal(
    await prisma.orgAccess.findUnique({
      where: { unique_event_org_access: key },
    }),
    null,
  );
  assert.deepEqual(
    await prisma.eventParticipant.findUnique({
      where: { id: registration.id },
    }),
    registration,
  );
});

after(async () => {
  for (const id of eventIds)
    await prisma.event.delete({ where: { id } }).catch(() => {});
  if (userIds.size)
    await prisma.user
      .deleteMany({ where: { id: { in: [...userIds] } } })
      .catch(() => {});
  await prisma.$disconnect();
});

test("crew import and manual invites preserve position, approval and re-add require a new key", async () => {
  const { user: host, token } = await user(),
    { user: guest, token: guestToken } = await user();
  const event = await eventWithUser({ userId: host.id });
  const base = "/api/events/" + event.id,
    teams = base + "/organizing-teams";
  const auth = "Bearer " + token;
  const guestAuth = "Bearer " + guestToken;
  const csv =
    "Team Code,Team Name,Participant Name,Phone,Email,Role,Ignored\nA,Design,Jane,9876543210," +
    guest.email +
    ",Member,x\nA,Design,Lead,9787654321,lead@example.test,Lead,y";
  await request(app)
    .post(teams + "/import")
    .set("Authorization", auth)
    .attach("file", Buffer.from(csv), "crew.csv")
    .expect(201);
  const list = async () =>
    (await request(app).get(teams).set("Authorization", auth).expect(200)).body;
  const team = (await list()).teams[0],
    member = team.members.find((m) => m.name === "Jane");
  const path = teams + "/" + team.id + "/members";
  const profile = {
    name: "Jane",
    phone: guest.phone,
    email: guest.email,
    role: "co-leader",
  };
  await request(app)
    .patch(path + "/" + member.id)
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  const edited = (await list()).teams[0].members;
  assert.equal(edited.find((m) => m.name === "Lead").role, "leader");
  assert.equal(edited.find((m) => m.id === member.id).role, "co-leader");
  const join = (inviteKey) =>
    request(app)
      .post("/api/auth/join")
      .set("Authorization", guestAuth)
      .send({ inviteKey });
  await join(member.inviteKey).expect(202);
  const pending = (await list()).requests[0];
  const { code } = (
    await request(app).get("/api/auth/join").set("Authorization", guestAuth)
  ).body.requests[0];
  await request(app)
    .post(base + "/join-requests/" + pending.id)
    .set("Authorization", auth)
    .send({ decision: "approve", code })
    .expect(200);
  const saved = await request(app)
    .patch(path + "/" + member.id)
    .set("Authorization", auth)
    .send({ ...profile, role: "member" })
    .expect(200);
  assert.equal(saved.body.member.inviteKey, undefined);
  assert.equal(saved.body.member.accessLevel, "member");
  await request(app)
    .delete(path + "/" + member.id)
    .set("Authorization", auth)
    .expect(200);
  await request(app).get(teams).set("Authorization", guestAuth).expect(403);
  await request(app)
    .post(path)
    .set("Authorization", auth)
    .send({ ...profile, email: "" })
    .expect(400);
  const again = await request(app)
    .post(path)
    .set("Authorization", auth)
    .send(profile)
    .expect(201);
  const newKey = again.body.member.inviteKey;
  assert.ok(newKey && newKey !== member.inviteKey);
  await join(member.inviteKey).expect(400);
  await join(newKey).expect(202);
});
