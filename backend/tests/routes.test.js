import test from "node:test";
import request from "supertest";
import app from "../src/app.js";

// Exercise the mounted URLs, including legacy paths. No credentials or real IDs.
const paths = {
  get: ["events", "events/id"],
  post: [
    "events",
    "qr/verify",
    "participants/id/register",
    "participants/id/participants/import",
  ],
  patch: [
    "tasks/id",
    "tasks/id/status",
    "stages/id",
    "events/id",
    "events/id/status",
    "participants/id/status",
    "participants/id/participants/person/status",
  ],
  put: ["events/id/organizing-teams/self"],
  delete: ["events/id/organizing-teams/team/members/person"],
};
for (const base of ["events/id", "tasks/id"]) {
  paths.get.push(base + "/tasks", base + "/tasks/export");
  paths.post.push(base + "/tasks");
}
for (const base of ["events/id", "stages/id"]) {
  paths.get.push(base + "/stages");
  paths.post.push(base + "/stages");
}
for (const resource of [
  "duties",
  "inventory",
  "resources",
  "issues",
  "organizing-teams",
]) {
  paths.get.push("events/id/" + resource);
  paths.post.push("events/id/" + resource);
}
paths.get.push(
  "participants/id/participants",
  "participants/id/participants/export",
);
paths.post.push("events/id/organizing-teams/team/members");
for (const suffix of [
  "duties/duty",
  "inventory/item",
  "resources/resource",
  "issues/report/status",
  "issues/report/close",
  "organizing-teams/team/members/person",
  "organizing-teams/team/members/person/key",
])
  paths.patch.push("events/id/" + suffix);
for (const base of ["participants/id", "participants"])
  for (const field of ["status", "notes"])
    paths.patch.push(base + "/teams/team/" + field);

test("protected routes are mounted and require authentication", async () => {
  const client = request(app);
  for (const [method, urls] of Object.entries(paths))
    for (const url of urls)
      await client[method]("/api/" + url)
        .send({})
        .expect(401);
});
test("auth aliases validate empty requests and public pages load", async () => {
  for (const base of ["/api/auth", "/auth"]) {
    await request(app)
      .get(base + "/me")
      .expect(401);
    await request(app)
      .patch(base + "/password")
      .send({})
      .expect(401);
    for (const action of ["register", "login"])
      await request(app)
        .post(base + "/" + action)
        .send({})
        .expect(400);
  }
  for (const path of ["/", "/health", "/docs"])
    await request(app).get(path).expect(200);
});
