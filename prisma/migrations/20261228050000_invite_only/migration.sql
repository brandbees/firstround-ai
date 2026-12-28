-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN "inviteNonce" TEXT;
ALTER TABLE "Candidate" ADD COLUMN "inviteExpiresAt" TIMESTAMP(3);

-- Backfill invites for existing non-test candidates so current screens still open.
UPDATE "Candidate"
SET
  "inviteNonce" = replace(gen_random_uuid()::text, '-', ''),
  "inviteExpiresAt" = NOW() + INTERVAL '14 days'
WHERE "source" <> 'poc'
  AND "inviteNonce" IS NULL;

-- One invited/inbound candidate per role email. Desk test callers stay unrestricted.
CREATE UNIQUE INDEX "Candidate_roleId_email_invited_key"
ON "Candidate" ("roleId", "email")
WHERE "source" <> 'poc';
