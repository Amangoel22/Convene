# Convene QA task list

13 December 2026 · Local review against 4d42ddc

## Implemented locally

- [x] Enforce eight or more characters, uppercase and punctuation or a symbol for new passwords and changes. Allow up to 72 UTF-8 bytes. Add independent visibility controls. Keep existing login compatibility except for retired passwords.
- [x] Derive initials from the signed-in name. Verify Priya Singh displays PS.
- [x] Separate team position from access permissions. Show Lead, Co-lead and Member in order. Confirm changing a Member to Co-lead preserves the Lead across reload.
- [x] Show failed edits. Retry temporary session lookup failures. Revoke only the current session on ordinary logout. Keep explicit global logout and global password-change invalidation. Older cookies use a digest of the verified token. Identical legacy cookies share a session until the user signs in again.
- [x] Match pending crew invitations by key, email and phone on request and recheck at approval. Remind registrants about spaces. Confirm the request code with the person through an independent trusted channel. Matching an address alone does not prove inbox ownership.
- [x] Show pending crew names in red. Hide linked keys and issue fresh keys for re-added invitations. Update legacy pending invitations with the intended email before use.
- [x] Enforce the [five required spreadsheet fields](09-import-export.md). Ignore unknown columns. Reject Tel Phone as a substitute for Phone. Keep participant uploads separate from organizing invitations.
- [x] Reduce application error details and use request IDs. The provided browser screenshots show rejected requests and record IDs. Mask IDs before sharing publicly.

## Local verification and rollout

- [x] Test desktop and mobile Chromium sessions for the same account. Check password visibility, initials, crew upload, position changes after reload and continued access on the other device after logout.
- [ ] Review the additive migration for invited email and session revocations before deploying. Regenerate the Prisma client with the matching schema. No shared database was migrated for this change.
- [ ] On staging, verify production cookie behavior after inactivity, inspect hosting logs and correlate 401s. The screenshots alone do not establish the original cause.
- [ ] Define trusted identity verification before allowing self-service activation of disabled participant-only records. Existing placeholders cannot be claimed by email alone.
