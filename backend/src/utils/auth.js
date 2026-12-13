// Purpose: auth implements this source module.
import "dotenv/config";
import { createHmac, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const production = process.env.NODE_ENV === "production";
if (!["development", "test", "production"].includes(process.env.NODE_ENV))
  throw new Error("Set NODE_ENV to development, test or production.");
const secret = process.env.JWT_SECRET?.trim();
const strong = secret?.length >= 32 && !secret.includes("change_me");
if (!strong && !["development", "test"].includes(process.env.NODE_ENV))
  throw new Error("Configure JWT_SECRET with at least 32 random bytes.");
if (!strong)
  console.warn("Using ephemeral development key. Sessions expire on restart.");
const JWT_SECRET = strong ? secret : randomBytes(32);
// A short-lived code shown only to the signed-in applicant. No plaintext code is stored.
export function confirmationCode(requestId) {
  return createHmac("sha256", JWT_SECRET)
    .update("event-join:" + requestId)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
}
const weekMinutes = 7 * 24 * 60;
const minutes = Number(process.env.SESSION_MINUTES ?? weekMinutes);
if (!Number.isInteger(minutes) || minutes < 1 || minutes > weekMinutes)
  throw new Error(`SESSION_MINUTES must be 1–${weekMinutes}`);
const JWT_EXPIRES_IN = minutes * 60;
export const cookieName = production ? "__Host-convene" : "convene_session";
export const cookieOptions = {
  httpOnly: true,
  secure: production,
  sameSite: production ? "none" : "lax",
  path: "/",
};
export function sessionCookie(req) {
  const prefix = cookieName + "=";
  return req.headers.cookie
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(prefix))
    ?.slice(prefix.length);
}
export function issueSession(res, user) {
  if (!Number.isInteger(user.sessionVersion))
    throw new Error("Missing session version");
  res.cookie(
    cookieName,
    generateToken({ userId: user.id, version: user.sessionVersion }),
    { ...cookieOptions, maxAge: JWT_EXPIRES_IN * 1000 },
  );
}
const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || "10", 10);

/**
 * Hash a plain-text password using bcrypt
 */
// Handles hashPassword.
export async function hashPassword(password) {
  return await bcrypt.hash(password, SALT_ROUNDS);
}

/**
 * Compare plain-text password with hashed password
 */
// Handles comparePassword.
export async function comparePassword(password, hashedPassword) {
  return await bcrypt.compare(password, hashedPassword);
}

/**
 * Generate a JWT token containing user payload
 */
// Handles generateToken.
export function generateToken(payload) {
  return jwt.sign({ version: 0, ...payload }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

/**
 * Verify JWT token string
 */
// Handles verifyToken.
export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
      maxAge: JWT_EXPIRES_IN,
    });
  } catch {
    return null;
  }
}
