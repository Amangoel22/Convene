CREATE TABLE "event_join_requests" (
  "id" UUID PRIMARY KEY,
  "member_id" UUID NOT NULL UNIQUE REFERENCES "org_members"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "expires_at" TIMESTAMPTZ NOT NULL
);
CREATE INDEX "event_join_requests_user_id_idx" ON "event_join_requests"("user_id");
ALTER TABLE "event_join_requests" ENABLE ROW LEVEL SECURITY;
