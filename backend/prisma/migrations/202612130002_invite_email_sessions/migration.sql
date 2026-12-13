ALTER TABLE "org_members" ADD COLUMN "invited_email" VARCHAR(255);
CREATE TABLE "revoked_sessions" (
  "id" UUID PRIMARY KEY,
  "expires_at" TIMESTAMPTZ NOT NULL
);
CREATE INDEX "revoked_sessions_expires_at_idx" ON "revoked_sessions" ("expires_at");
ALTER TABLE "revoked_sessions" ENABLE ROW LEVEL SECURITY;
