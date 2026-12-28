-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN "inviteMailSent" BOOLEAN;
ALTER TABLE "Candidate" ADD COLUMN "retryAllowed" BOOLEAN NOT NULL DEFAULT false;
