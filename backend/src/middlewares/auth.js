// Purpose: auth implements this source module.
import { organizingEventIds } from "../utils/organizingTeam.js";
import { sessionCookie, verifyToken } from "../utils/auth.js";
import { prisma } from "../config/prisma.js";

// Handles authenticate.
export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const cookie = sessionCookie(req);
  if (cookie && authHeader)
    return res.status(400).json({ error: "Conflicting credentials." });
  if (
    !cookie &&
    (process.env.NODE_ENV === "production" ||
      !authHeader?.startsWith("Bearer "))
  )
    return res
      .status(401)
      .json({ error: "Access denied. Authentication token missing." });
  const decoded = verifyToken(cookie || authHeader.slice(7));
  if (!decoded?.userId || !Number.isInteger(decoded.version))
    return res
      .status(401)
      .json({ error: "Invalid or expired authentication token." });
  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        sessionVersion: true,
        name: true,
        email: true,
        phone: true,
        avatarUrl: true,
      },
    });
    if (!user)
      return res.status(404).json({ error: "User account not found." });
    if (decoded.version !== user.sessionVersion)
      return res.status(401).json({ error: "Session expired." });
    const { sessionVersion, ...profile } = user;
    req.sessionVersion = sessionVersion;
    req.user = profile;
    next();
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Authentication check failed.", details: error.message });
  }
}

// Handles authorizeEventMembership.
export function authorizeEventMembership(
  allowedRoles = ["organizer", "participant"],
) {
  return async (req, res, next) => {
    const eventId = req.params.eventId || req.body.eventId;
    if (!eventId)
      return res
        .status(400)
        .json({ error: "Event ID is required for authorization check." });
    try {
      const membership = await prisma.eventMembership.findUnique({
        where: { unique_event_user: { eventId, userId: req.user.id } },
      });
      if (!membership || !allowedRoles.includes(membership.role))
        return res.status(403).json({ error: "Access denied for this event." });
      req.eventId = eventId;
      req.eventMembership = membership;
      next();
    } catch (error) {
      return res.status(500).json({
        error: "Event authorization check failed.",
        details: error.message,
      });
    }
  };
}

// Read access for the organizing workspace. Keep lead-only writes separate.
export const authorizeOrganizingTeam = [
  authorizeEventMembership(),
  async (req, res, next) => {
    try {
      const ids = await organizingEventIds(req.user.id, [req.eventMembership]);
      if (!ids.has(req.eventId))
        return res.status(403).json({ error: "Access denied for this event." });
      next();
    } catch {
      return res
        .status(500)
        .json({ error: "Could not verify organizing team access." });
    }
  },
];

// Handles authorizeOrgLead.
export function authorizeOrgLead() {
  return async (req, res, next) => {
    const eventId = req.eventId || req.params.eventId || req.body.eventId;
    try {
      const access = await prisma.orgAccess.findUnique({
        where: { unique_event_org_access: { eventId, userId: req.user.id } },
      });
      if (!access || access.accessLevel !== "lead")
        return res.status(403).json({
          error: "Access denied. Organizing lead access is required.",
        });
      next();
    } catch (error) {
      return res.status(500).json({
        error: "Organizing access check failed.",
        details: error.message,
      });
    }
  };
}
