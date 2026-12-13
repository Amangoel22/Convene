-- Keep the original unique index for Prisma's exact email lookups.
CREATE UNIQUE INDEX IF NOT EXISTS users_normalized_email_key
ON public.users (lower(btrim(email)));
