// API TEST FILE: Covers participant registration, import/export, listing, check-in, and team updates.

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
      name: "Participant Test User",
      email: `${unique("participant")}@example.com`,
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
      name: unique("Participant Event"),
      type: "Conference",
      startDate: new Date("2030-01-01"),
      endDate: new Date("2030-01-01"),
      startTime: "09:00",
      endTime: "17:00",
      memberships: userId ? { create: { userId, role } } : undefined,
      orgAccess:
        userId && role === "organizer"
          ? { create: { userId, accessLevel } }
          : undefined,
    },
  });
  eventIds.add(event.id);
  return event;
}

async function participant(eventId, userId) {
  return prisma.eventParticipant.create({
    data: {
      eventId,
      userId,
      participantCode: unique("PART"),
      qrToken: randomUUID(),
      checkInStatus: "Unconfirmed",
    },
  });
}

async function participantTeam(eventId, userId) {
  const team = await prisma.participantTeam.create({
    data: { eventId, name: unique("Team"), teamCode: unique("TEAM") },
  });
  await prisma.participantTeamMember.create({
    data: { participantTeamId: team.id, userId, role: "lead" },
  });
  return team;
}

// API: POST /api/participants/:eventId/register — requires authentication.
test("registration rejects unauthenticated requests", async () => {
  const event = await eventWithUser();
  const response = await request(app)
    .post(`/api/participants/${event.id}/register`)
    .send({ memberName: "Alex" });
  assert.equal(response.statusCode, 401);
});

test("only an organizer for this event can register participants", async () => {
  const { user: attendee, token } = await user();
  const event = await eventWithUser({
    userId: attendee.id,
    role: "participant",
  });
  const other = await eventWithUser();
  await eventWithUser({ userId: attendee.id });
  for (const eventId of [event.id, other.id, randomUUID()]) {
    const response = await request(app)
      .post(`/api/participants/${eventId}/register`)
      .set("Authorization", `Bearer ${token}`)
      .send({ memberName: "Alex" });
    assert.equal(response.statusCode, 403);
  }
});

// API: POST /api/participants/:eventId/register — validates phone input.
test("registration rejects non-numeric phone values", async () => {
  const { user: organizer, token } = await user();
  const event = await eventWithUser({ userId: organizer.id });
  const response = await request(app)
    .post(`/api/participants/${event.id}/register`)
    .set("Authorization", `Bearer ${token}`)
    .send({ memberName: "Alex", memberPhone: "98-765" });
  assert.equal(response.statusCode, 400);
  assert.match(response.body.error, /Member Phone/);
});

// API: POST /api/participants/:eventId/register — registers an individual participant.
test("registration creates an individual participant", async () => {
  const { user: registrant } = await user();
  const { user: organizer, token } = await user();
  const event = await eventWithUser({ userId: organizer.id });
  const response = await request(app)
    .post(`/api/participants/${event.id}/register`)
    .set("Authorization", `Bearer ${token}`)
    .send({
      memberName: "  Alex  ",
      memberEmail: registrant.email,
      memberPhone: "9876543210",
    });
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.participant.user.name, registrant.name);
  assert.equal(response.body.participant.checkInStatus, "Unconfirmed");
});

// API: POST /api/participants/:eventId/register — rejects a missing existing team.
test("registration rejects a nonexistent target team", async () => {
  const { user: organizer, token } = await user();
  const event = await eventWithUser({ userId: organizer.id });
  const response = await request(app)
    .post(`/api/participants/${event.id}/register`)
    .set("Authorization", `Bearer ${token}`)
    .send({
      mode: "existingTeam",
      targetTeamId: randomUUID(),
      memberName: "Alex",
    });
  assert.equal(response.statusCode, 404);
  assert.equal(response.body.error, "Target team not found.");
});

// API: POST /api/participants/:eventId/participants/import — requires a workbook file.
test("participant import rejects a missing file", async () => {
  const { user: organizer, token } = await user();
  const event = await eventWithUser({ userId: organizer.id });
  const response = await request(app)
    .post(`/api/participants/${event.id}/participants/import`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "An XLSX, XLS, or CSV file is required.");
});

// API: POST /api/participants/:eventId/participants/import — rejects unsupported extensions.
test("participant import rejects unsupported file types", async () => {
  const { user: organizer, token } = await user();
  const event = await eventWithUser({ userId: organizer.id });
  const response = await request(app)
    .post(`/api/participants/${event.id}/participants/import`)
    .set("Authorization", `Bearer ${token}`)
    .attach("file", Buffer.from("not a workbook"), {
      filename: "participants.txt",
      contentType: "text/plain",
    });
  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.error,
    "Only XLSX, XLS, and CSV files are supported.",
  );
});

test("participant membership never exposes another team's roster or exports", async () => {
  const { user: attendee, token } = await user();
  const { user: other } = await user();
  const event = await eventWithUser({
    userId: attendee.id,
    role: "participant",
  });
  const organized = await eventWithUser({ userId: attendee.id });
  await participant(event.id, other.id);
  await participantTeam(event.id, other.id);
  const get = (path) =>
    request(app).get(path).set("Authorization", `Bearer ${token}`);

  const list = await get("/api/events").expect(200);
  const access = new Map(
    list.body.events.map((e) => [e.id, e.isOrganizingTeam]),
  );
  assert.equal(access.get(event.id), false);
  assert.equal(access.get(organized.id), true);
  const detail = await get(`/api/events/${event.id}`).expect(200);
  assert.equal(detail.body.event.id, event.id);
  assert.equal("participants" in detail.body.event, false);
  assert.equal("participantTeams" in detail.body.event, false);
  assert.equal(JSON.stringify(detail.body).includes(other.email), false);

  await get(`/api/participants/${event.id}/participants`).expect(403);
  await get(`/api/participants/${event.id}/participants/export`).expect(403);
  await get(`/api/events/${event.id}/tasks`).expect(403);
  await get(`/api/events/${event.id}/tasks/export`).expect(403);
  await get(`/api/events/${event.id}/organizing-teams`).expect(403);
  await get(`/api/events/${event.id}/duties`).expect(403);
});

test("organizers can read rosters and only register against a team in the same event", async () => {
  const { user: organizer, token } = await user();
  const { user: attendee } = await user();
  const first = await eventWithUser({ userId: organizer.id });
  const second = await eventWithUser({ userId: organizer.id });
  const a = await participant(first.id, attendee.id);
  const b = await participant(second.id, attendee.id);
  const team = await participantTeam(first.id, attendee.id);
  const auth = `Bearer ${token}`;
  const get = (path) => request(app).get(path).set("Authorization", auth);
  const detail = await get(`/api/events/${first.id}`).expect(200);
  assert.equal(detail.body.event.participantTeams[0].id, team.id);
  assert.equal(detail.body.event.participants[0].id, a.id);
  const list = await get(`/api/participants/${second.id}/participants`).expect(
    200,
  );
  assert.equal(list.body.participants[0].id, b.id);

  await request(app)
    .post(`/api/participants/${second.id}/register`)
    .set("Authorization", auth)
    .send({
      mode: "existingTeam",
      targetTeamId: team.id,
      memberEmail: attendee.email,
    })
    .expect(404);
});

// API: GET /api/participants/:eventId/participants — rejects a wrong-event user.
test("participant list rejects a wrong-event user", async () => {
  const event = await eventWithUser();
  const { token } = await user();
  const response = await request(app)
    .get(`/api/participants/${event.id}/participants`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(response.statusCode, 403);
});

// API: GET /api/participants/:eventId/participants/export — exports an authorized event workbook.
test("participant export returns an XLSX workbook", async () => {
  const { user: member, token } = await user();
  const event = await eventWithUser({ userId: member.id });
  const response = await request(app)
    .get(`/api/participants/${event.id}/participants/export`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(response.statusCode, 200);
  assert.match(response.headers["content-type"], /spreadsheetml/);
  assert.match(response.headers["content-disposition"], /attachment/);
});

// API: PATCH /api/participants/:id/status — rejects a non-organizer.
test("participant status rejects a non-organizer", async () => {
  const { user: participantUser, token } = await user();
  const event = await eventWithUser();
  const record = await participant(event.id, participantUser.id);
  const response = await request(app)
    .patch(`/api/participants/${record.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ checkInStatus: "Checked In" });
  assert.equal(response.statusCode, 403);
});

// API: PATCH /api/participants/:id/status — updates status and notes for an organizer.
test("participant status updates status and notes", async () => {
  const { user: organizer, token } = await user();
  const event = await eventWithUser({ userId: organizer.id });
  const record = await participant(event.id, organizer.id);
  const response = await request(app)
    .patch(`/api/participants/${record.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ checkInStatus: "Checked In", internalNotes: "  Arrived  " });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.participant.checkInStatus, "Checked_In");
  assert.equal(response.body.participant.internalNotes, "  Arrived  ");
});

// API: PATCH /api/participants/teams/:teamId/status — rejects a non-member.
test("team status rejects a non-member", async () => {
  const { user: owner } = await user();
  const event = await eventWithUser({ userId: owner.id });
  const team = await participantTeam(event.id, owner.id);
  const { token } = await user();
  const response = await request(app)
    .patch(`/api/participants/teams/${team.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ status: "Checked In" });
  assert.equal(response.statusCode, 403);
});

// API: PATCH /api/participants/teams/:teamId/notes — updates notes for an organizer.
test("team notes update for an event organizer", async () => {
  const { user: organizer, token } = await user();
  const event = await eventWithUser({ userId: organizer.id });
  const team = await participantTeam(event.id, organizer.id);
  const response = await request(app)
    .patch(`/api/participants/teams/${team.id}/notes`)
    .set("Authorization", `Bearer ${token}`)
    .send({ internalNotes: "Stage near entrance" });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.team.internalNotes, "Stage near entrance");
});

test("same attendee in two events has independent check-ins, notes and teams", async () => {
  const { user: organizer, token } = await user();
  const { user: attendee } = await user();
  const first = await eventWithUser({ userId: organizer.id });
  const second = await eventWithUser({ userId: organizer.id });
  const a = await participant(first.id, attendee.id);
  const b = await participant(second.id, attendee.id);
  const teamA = await participantTeam(first.id, attendee.id);
  const teamB = await participantTeam(second.id, attendee.id);
  const patch = (path, data) =>
    request(app)
      .patch(`/api/participants/${path}`)
      .set("Authorization", `Bearer ${token}`)
      .send(data);
  const arrival = { checkInStatus: "Checked In" };
  const note = { internalNotes: "Only in second event" };
  await patch(`${attendee.id}/status`, arrival).expect(404);
  await patch(`${first.id}/participants/${b.id}/status`, arrival).expect(404);
  await patch(`${first.id}/teams/${teamB.id}/notes`, note).expect(404);
  await patch(`${first.id}/teams/${teamB.id}/status`, {
    status: "Confirmed",
  }).expect(404);
  await patch(`${second.id}/participants/${b.id}/status`, arrival).expect(200);
  await patch(`${second.id}/participants/${b.id}/status`, note).expect(200);
  await patch(`${second.id}/teams/${teamB.id}/notes`, note).expect(200);
  await patch(`${second.id}/teams/${teamB.id}/status`, {
    status: "Confirmed",
  }).expect(200);
  assert.deepEqual(
    await prisma.eventParticipant.findUnique({ where: { id: a.id } }),
    a,
  );
  assert.deepEqual(
    await prisma.participantTeam.findUnique({ where: { id: teamA.id } }),
    teamA,
  );
  const afterB = await prisma.eventParticipant.findUnique({
    where: { id: b.id },
  });
  assert.equal(afterB.checkInStatus, "Checked_In");
  assert.equal(afterB.internalNotes, note.internalNotes);
  const afterTeam = await prisma.participantTeam.findUnique({
    where: { id: teamB.id },
  });
  assert.equal(afterTeam.status, "Confirmed");
  assert.equal(afterTeam.internalNotes, note.internalNotes);
});

test("imports update the event registration without rewriting a shared user or another event", async () => {
  const { user: organizer, token } = await user();
  const { user: attendee } = await user();
  const first = await eventWithUser({ userId: organizer.id });
  const second = await eventWithUser({ userId: organizer.id });
  const original = await participant(first.id, attendee.id);
  const previous = await participantTeam(first.id, attendee.id);
  const csv =
    "Team Code,Team Name,Participant Name,Email,Phone,Participant Status,Notes\n" +
    `${previous.teamCode},Other team,Different Name,${attendee.email},9123456789,Confirmed,Second event`;
  await request(app)
    .post(`/api/participants/${second.id}/participants/import`)
    .set("Authorization", `Bearer ${token}`)
    .attach("file", Buffer.from(csv), {
      filename: "import.csv",
      contentType: "text/csv",
    })
    .expect(201);
  assert.deepEqual(
    await prisma.user.findUnique({ where: { id: attendee.id } }),
    attendee,
  );
  assert.deepEqual(
    await prisma.eventParticipant.findUnique({ where: { id: original.id } }),
    original,
  );
  assert.deepEqual(
    await prisma.participantTeam.findUnique({ where: { id: previous.id } }),
    previous,
  );
  const changed = await prisma.eventParticipant.findFirst({
    where: { eventId: second.id, userId: attendee.id },
  });
  assert.equal(changed.checkInStatus, "Confirmed");
  assert.equal(changed.internalNotes, "Second event");
});

test("member access cannot change check-in even with legacy organizer membership", async () => {
  const { user: organizer, token } = await user();
  const { user: attendee } = await user();
  const event = await eventWithUser({
    userId: organizer.id,
    accessLevel: "member",
  });
  const record = await participant(event.id, attendee.id);

  await request(app)
    .patch(`/api/participants/${event.id}/participants/${record.id}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ checkInStatus: "Checked In" })
    .expect(403);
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

test("participant imports reject incomplete sheets atomically and preserve omitted fields on repeat", async () => {
  const { user: host, token } = await user();
  const { user: attendee } = await user();
  const event = await eventWithUser({ userId: host.id });
  const send = (csv) =>
    request(app)
      .post(`/api/participants/${event.id}/participants/import`)
      .set("Authorization", "Bearer " + token)
      .attach("file", Buffer.from(csv), "data.csv");
  const header = "Team Code,Team Name,Participant Name,Phone,Email";
  const row = "WX,One,Test,9876543210," + attendee.email;
  await send(header + "\n" + row + "\nWX,One,Other,,other@example.com").expect(
    422,
  );
  assert.equal(
    await prisma.participantTeam.count({ where: { eventId: event.id } }),
    0,
  );
  await send(
    header +
      ",Role,Participant Status,Notes\n" +
      row +
      ",Leader,Confirmed,Keep",
  ).expect(201);
  await send(header + ",Unexpected\n" + row + ",Ignored").expect(201);
  const record = await prisma.eventParticipant.findFirst({
    where: { eventId: event.id, userId: attendee.id },
  });
  assert.equal(record.internalNotes, "Keep");
  assert.equal(record.checkInStatus, "Confirmed");
  const team = await prisma.participantTeam.findFirst({
    where: { eventId: event.id },
    include: { members: true },
  });
  assert.equal(team.members[0].role, "lead");
});
