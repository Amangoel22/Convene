# Convene security update · 12 December 2026

## Issues and fixes

| Issue | Change |
| --- | --- |
| Predictable signing key and late environment loading | Load configuration before signing. Production rejects missing or short keys. Development and tests can use a temporary random key. |
| Shared import and seed passwords | New participant records have disabled logins. Both historical shared passwords are denied. Development seeding requires a private organizer password. Existing affected accounts need verified recovery. |
| Browser JavaScript could read stored tokens | Removed localStorage token handling, cleared legacy tokens and moved sessions to HttpOnly cookies with Secure and a host-only prefix in production. |
| Conflicting identity headers | Production accepts only verified session cookies. Conflicting authorization headers are rejected. Server-side user and membership records determine access. A copied valid cookie remains sensitive. |
| Logout and password changes left tokens usable | The database stores a session version. Logout revokes every device. A password change revokes old sessions and issues a replacement to the current browser. |
| Seven-day sessions | Default lifetime is 60 minutes, configurable from 1 to 120 minutes. |
| Unrestricted credentialed CORS | Production requires the exact configured HTTPS frontend origin. Local origins are limited to development and tests. |
| Cookie request forgery | Browser writes require a custom header and origin checks. |
| Unlimited login attempts | Authentication routes share 15-minute counters across aliases, with limits of 60 per IP and 15 per email or password-change account. Counters reset on process restart. |
| Inconsistent password validation | Registration and changes require 15 characters after trimming and at most 72 UTF-8 bytes for bcrypt. |
| Internal errors returned to clients | Central middleware replaces server error JSON with a generic response. |
| Inline scripts and missing frontend headers | API documentation uses a per-response script nonce. The frontend build embeds a script policy and emits host header rules. Preview returns CSP, frame and MIME protections. Inline styles remain permitted. |
| New registration received 401 | Registration now selects the stored session version. Session issuance rejects missing versions. Regression tests access events immediately after registration. |
| Seed failed on required invite key | Generate a random organizer key, set lead access and link the duty assignment to the organizer. |
| Landing page exposed white space | The existing landing CSS matches the viewport background to the theme and limits vertical overscroll. Safari behavior remains unverified. |

## Verification

The original schema was created in disposable local PostgreSQL and the new session migration applied successfully. The initial run reproduced the invited-user failure. After correction, all 179 backend and 9 frontend tests passed. Build, lint and whitespace checks passed. Local seeding created 40 participants. Organizer sign-in, event details, tasks, duties, organizing teams, logout and denial after logout passed.

## Release requirements

Follow the session security rollout in README.md before deploying. Apply the session version migration, regenerate Prisma, set a strong JWT_SECRET, NODE_ENV, CLIENT_URL and VITE_API_URL, and release both builds together. Use same-site HTTPS domains to avoid third-party cookie blocking. Confirm static host headers and proxy configuration. Use a shared limiter for multiple instances. Do not seed production.

No remote database changes, live Supabase uploads, production deployment or Safari testing were performed.
