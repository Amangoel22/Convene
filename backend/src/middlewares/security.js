import "dotenv/config";
import { sessionCookie } from "../utils/auth.js";
import cors from "cors";

const origins = new Set(
  process.env.NODE_ENV === "production"
    ? []
    : [
        "http://localhost:5173",
        "http://localhost:5000",
        "http://localhost:4173",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:4173",
      ],
);
if (process.env.NODE_ENV === "production" && !process.env.CLIENT_URL)
  throw new Error("Configure CLIENT_URL for production");
if (process.env.CLIENT_URL) {
  const client = new URL(process.env.CLIENT_URL);
  if (
    client.origin === "null" ||
    (process.env.NODE_ENV === "production" && client.protocol !== "https:")
  )
    throw new Error("Invalid CLIENT_URL");
  origins.add(client.origin);
}
export const allowClient = cors({ origin: [...origins], credentials: true });

export function protectRequests(req, res, next) {
  const origin = req.get("Origin");
  if (origin && !origins.has(origin)) return res.sendStatus(403);
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    (sessionCookie(req) || origin) &&
    req.get("X-Convene-Request") !== "1"
  )
    return res.sendStatus(403);
  res.set("Cache-Control", "no-store");
  next();
}

// Per-process fixed windows. Share buckets across both auth route mounts.
const buckets = new Map();
const windowMs = 15 * 60 * 1000;
setInterval(() => {
  for (const [key, value] of buckets)
    if (value.until <= Date.now()) buckets.delete(key);
}, windowMs).unref();

export function limitAuth(req, res, next) {
  const keys = [["ip:" + req.ip, 60]];
  if (typeof req.body?.email === "string")
    keys.push([
      "email:" + req.body.email.trim().toLowerCase().slice(0, 255),
      15,
    ]);
  if (req.user) keys.push(["user:" + req.user.id, 15]);
  for (const [key, max] of keys) {
    let bucket = buckets.get(key);
    if (!bucket || bucket.until <= Date.now()) {
      bucket = { count: 0, until: Date.now() + windowMs };
      buckets.set(key, bucket);
    }
    if (++bucket.count > max) {
      res.set(
        "Retry-After",
        String(Math.ceil((bucket.until - Date.now()) / 1000)),
      );
      return res
        .status(429)
        .json({ error: "Too many attempts. Please try again later." });
    }
  }
  next();
}
