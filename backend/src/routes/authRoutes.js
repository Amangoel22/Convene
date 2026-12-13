import { requestInvite, InviteError } from "../utils/invites.js";
// Provides account registration, login, and authenticated profile endpoints.
import express from "express";
import { prisma } from "../config/prisma.js";
import {
  hashPassword,
  comparePassword,
  issueSession,
  confirmationCode,
  cookieName,
  cookieOptions,
} from "../utils/auth.js";
import { normalizeEmail, validEmail, findAccount } from "../utils/email.js";
import { authenticate } from "../middlewares/auth.js";

import { limitAuth } from "../middlewares/security.js";
const router = express.Router();
const retiredPasswords = new Set(["password123", "12345678"]);
const passwordError =
  "Use at least 8 characters with an uppercase letter and a special character (maximum 72 UTF-8 bytes).";
function validPassword(value) {
  return (
    typeof value === "string" &&
    Array.from(value.trim()).length >= 8 &&
    /\p{Lu}/u.test(value) &&
    /[\p{P}\p{S}]/u.test(value) &&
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
    email: rawEmail,
    password,
    phone,
    avatarUrl,
    inviteKey: rawInviteKey,
  } = req.body || {};

  const email = normalizeEmail(rawEmail);
  if (!name || !email || !password || !phone) {
    return res.status(400).json({
      error: "Name, email, password, and phone number are required fields.",
    });
  }

  if (retiredPasswords.has(password))
    return res
      .status(400)
      .json({ error: "Choose a different password. This one is retired." });
  if (!validPassword(password))
    return res.status(400).json({ error: passwordError });
  if (
    !validEmail(email) ||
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
    const existingUser = await findAccount(prisma, email);
    if (existingUser) {
      return res
        .status(409)
        .json({ error: "User with this email already exists." });
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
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

      if (inviteKey) await requestInvite(tx, inviteKey, user);
      return user;
    });

    const { sessionVersion, ...profile } = user;
    issueSession(res, { id: user.id, sessionVersion });

    return res.status(201).json({
      message: "User registered successfully.",
      user: profile,
      pendingInvite: Boolean(inviteKey),
    });
  } catch (error) {
    if (error instanceof InviteError)
      return res.status(error.status).json({ error: error.message });
    if (error.code === "P2002")
      return res
        .status(409)
        .json({ error: "Account or invitation already in use." });
    return res
      .status(500)
      .json({ error: "Registration failed.", details: error.message });
  }
});

router.get("/join", authenticate, async (req, res, next) => {
  try {
    const requests = await prisma.eventJoinRequest.findMany({
      where: {
        userId: req.user.id,
        expiresAt: { gt: new Date() },
        member: { userId: null },
      },
      select: {
        id: true,
        expiresAt: true,
        member: {
          select: {
            orgTeam: {
              select: { name: true, event: { select: { name: true } } },
            },
          },
        },
      },
    });
    return res.json({
      requests: requests.map((r) => ({
        team: r.member.orgTeam.name,
        event: r.member.orgTeam.event.name,
        expiresAt: r.expiresAt,
        code: confirmationCode(r.id),
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/join", authenticate, limitAuth, async (req, res, next) => {
  try {
    await prisma.$transaction((tx) =>
      requestInvite(tx, req.body?.inviteKey, req.user),
    );
    return res.status(202).json({ pendingInvite: true });
  } catch (error) {
    if (error instanceof InviteError)
      return res.status(error.status).json({ error: error.message });
    if (error.code === "P2002")
      return res
        .status(409)
        .json({ error: "Account or invitation already in use." });
    next(error);
  }
});

// -------------------------------------------------------------
// POST /api/auth/login - User Login
// -------------------------------------------------------------
// Authenticates a user and returns a session token.
router.post("/login", limitAuth, async (req, res) => {
  const { email: rawEmail, password } = req.body || {};
  const email = normalizeEmail(rawEmail);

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
    const user = await findAccount(prisma, email);
    // Retire the former shared import credential for existing rows too.
    if (
      !user ||
      user.passwordHash === "disabled" ||
      retiredPasswords.has(password)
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
  if (retiredPasswords.has(newPassword))
    return res
      .status(400)
      .json({ error: "Choose a different password. This one is retired." });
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
    if (req.body?.everywhere !== true) {
      await prisma.revokedSession.upsert({
        where: { id: req.sessionId },
        create: { id: req.sessionId, expiresAt: req.sessionExpiresAt },
        update: {},
      });
      await prisma.revokedSession.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      });
    } else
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
