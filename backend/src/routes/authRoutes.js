// Provides account registration, login, and authenticated profile endpoints.
import express from "express";
import { prisma } from "../config/prisma.js";
import {
  hashPassword,
  comparePassword,
  issueSession,
  cookieName,
  cookieOptions,
} from "../utils/auth.js";
import { authenticate } from "../middlewares/auth.js";

import { limitAuth } from "../middlewares/security.js";
const router = express.Router();
const passwordError = "Use at least 15 characters and at most 72 UTF-8 bytes.";
function validPassword(value) {
  return (
    typeof value === "string" &&
    Array.from(value.trim()).length >= 15 &&
    Buffer.byteLength(value) <= 72
  );
}

// -------------------------------------------------------------
// POST /api/auth/register - Register a new user
// -------------------------------------------------------------
// Registers a user and links an invite to the matching organization member.
router.post("/register", limitAuth, async (req, res) => {
  const {
    name,
    email,
    password,
    phone,
    avatarUrl,
    inviteKey: rawInviteKey,
  } = req.body || {};

  if (!name || !email || !password || !phone) {
    return res.status(400).json({
      error: "Name, email, password, and phone number are required fields.",
    });
  }

  if (!validPassword(password))
    return res.status(400).json({ error: passwordError });
  if (
    typeof email !== "string" ||
    typeof phone !== "string" ||
    typeof name !== "string" ||
    (rawInviteKey != null && typeof rawInviteKey !== "string")
  )
    return res.status(400).json({ error: "Invalid registration fields." });
  const normalizedPhone = phone.replace(/\D/g, "");
  if (!/^\d{10}$/.test(normalizedPhone)) {
    return res
      .status(400)
      .json({ error: "Phone number must contain exactly 10 digits." });
  }

  try {
    const inviteKey = rawInviteKey?.trim().toUpperCase() || null;
    const invitedMember = inviteKey
      ? await prisma.orgMember.findUnique({ where: { inviteKey } })
      : null;
    if (inviteKey && !invitedMember)
      return res.status(400).json({ error: "Invalid event invite key." });
    if (invitedMember?.userId)
      return res
        .status(409)
        .json({ error: "This event invite key has already been used." });
    if (
      invitedMember?.phone &&
      invitedMember.phone.replace(/\D/g, "") !== normalizedPhone
    ) {
      return res.status(400).json({
        error: "Phone number does not match the invited team member.",
      });
    }
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res
        .status(409)
        .json({ error: "User with this email already exists." });
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        phone: normalizedPhone,
        avatarUrl,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatarUrl: true,
        createdAt: true,
        sessionVersion: true,
      },
    });

    if (invitedMember) {
      await prisma.orgMember.update({
        where: { id: invitedMember.id },
        data: { userId: user.id },
      });
      await prisma.dutyAssignment.updateMany({
        where: { orgMemberId: invitedMember.id },
        data: { userId: user.id },
      });
      const invitedAccessLevel =
        invitedMember.accessLevel === "lead" ? "lead" : "member";
      await prisma.eventMembership.upsert({
        where: {
          unique_event_user: {
            eventId: invitedMember.eventId,
            userId: user.id,
          },
        },
        update: {},
        create: {
          eventId: invitedMember.eventId,
          userId: user.id,
          role: invitedAccessLevel === "lead" ? "organizer" : "participant",
        },
      });
      await prisma.orgAccess.upsert({
        where: {
          unique_event_org_access: {
            eventId: invitedMember.eventId,
            userId: user.id,
          },
        },
        update: { accessLevel: invitedAccessLevel },
        create: {
          eventId: invitedMember.eventId,
          userId: user.id,
          accessLevel: invitedAccessLevel,
        },
      });
    }

    const { sessionVersion, ...profile } = user;
    issueSession(res, { id: user.id, sessionVersion });

    return res.status(201).json({
      message: "User registered successfully.",
      user: profile,
      joinedEventId: invitedMember?.eventId || null,
    });
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Registration failed.", details: error.message });
  }
});

// -------------------------------------------------------------
// POST /api/auth/login - User Login
// -------------------------------------------------------------
// Authenticates a user and returns a session token.
router.post("/login", limitAuth, async (req, res) => {
  const { email, password } = req.body || {};

  if (
    !email ||
    !password ||
    typeof email !== "string" ||
    typeof password !== "string"
  ) {
    return res
      .status(400)
      .json({ error: "Email and password are required fields." });
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    // Retire the former shared import credential for existing rows too.
    if (
      !user ||
      user.passwordHash === "disabled" ||
      ["password123", "12345678"].includes(password)
    ) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const isMatch = await comparePassword(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    issueSession(res, user);

    return res.status(200).json({
      message: "Login successful.",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Login failed.", details: error.message });
  }
});

// -------------------------------------------------------------
// GET /api/auth/me - Get Current Authenticated Profile
// -------------------------------------------------------------
// Returns the currently authenticated user profile.
router.get("/me", authenticate, (req, res) => {
  return res.status(200).json({ user: req.user });
});

// -------------------------------------------------------------
// PATCH /api/auth/password - Change the authenticated user's password
// -------------------------------------------------------------
// Verifies the current password before persisting a newly hashed password.
router.patch("/password", authenticate, limitAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};

  if (typeof currentPassword !== "string" || !currentPassword || !newPassword) {
    return res
      .status(400)
      .json({ error: "Current password and new password are required." });
  }
  if (!validPassword(newPassword)) {
    return res.status(400).json({ error: passwordError });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { passwordHash: true },
    });
    if (!user || !(await comparePassword(currentPassword, user.passwordHash))) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    const passwordHash = await hashPassword(newPassword);
    const updated = await prisma.user.update({
      where: { id: req.user.id, sessionVersion: req.sessionVersion },
      data: { passwordHash, sessionVersion: { increment: 1 } },
      select: { id: true, sessionVersion: true },
    });
    issueSession(res, updated);
    return res.status(200).json({ message: "Password changed successfully." });
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Password change failed.", details: error.message });
  }
});

router.post("/logout", authenticate, async (req, res, next) => {
  try {
    await prisma.user.updateMany({
      where: { id: req.user.id, sessionVersion: req.sessionVersion },
      data: { sessionVersion: { increment: 1 } },
    });
    res.clearCookie(cookieName, cookieOptions).sendStatus(204);
  } catch (error) {
    next(error);
  }
});
export default router;
