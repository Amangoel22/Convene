// Purpose: auth implements this source module.
import { organizingEventIds } from "../utils/organizingTeam.js";
import { sessionCookie, verifySession } from "../utils/auth.js";
import { prisma } from "../config/prisma.js";

// Handles authenticate.
export async function authenticate(req, res, next) {
  function unauthorized(reason, error) {
    res.locals.authFailure = reason;
    return res.status(401).json({ error, code: "SESSION_ENDED" });
  }
  const authHeader = req.headers.authorization;
  const cookie = sessionCookie(req);
  if (cookie && authHeader)
    return res.status(400).json({ error: "Conflicting credentials." });
  if (
    !cookie &&
    (process.env.NODE_ENV === "production" ||
      !authHeader?.startsWith("Bearer "))
  )
    return unauthorized(
      "missing_session",
      "Access denied. Authentication token missing.",
    );
  const {
    claims: decoded,
    sessionId,
    reason,
  } = verifySession(cookie || authHeader.slice(7));
  if (!decoded)
    return unauthorized(reason, "Invalid or expired authentication token.");
  try {
    if (await prisma.revokedSession.findUnique({ where: { id: sessionId } }))
      return unauthorized("device_revoked", "Session expired.");
    req.sessionId = sessionId;
    req.sessionExpiresAt = new Date(decoded.exp * 1000);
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
      return unauthorized("account_revoked", "Session expired.");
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
