import { prisma } from "../config/prisma.js";

// Invited crew currently have participant memberships. Only recognize those
// with both a linked staff profile and explicit org access in the same event.
export async function organizingEventIds(userId, memberships) {
  const ids = new Set();
  const candidates = [];
  for (const { eventId, role } of memberships) {
    if (role === "organizer") ids.add(eventId);
    else if (role === "participant") candidates.push(eventId);
  }
  if (candidates.length) {
    const linked = await prisma.orgMember.findMany({
      where: { userId, eventId: { in: candidates } },
      select: { eventId: true },
    });
    if (linked.length) {
      const access = await prisma.orgAccess.findMany({
        where: { userId, eventId: { in: linked.map((m) => m.eventId) } },
        select: { eventId: true },
      });
      for (const { eventId } of access) ids.add(eventId);
    }
  }
  return ids;
}
