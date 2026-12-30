-- LinkedIn / Unipile foundation (additive; safe for existing rows)

-- 1) Status enum: recreate with the Unipile status set, keeping legacy values.
ALTER TYPE "LinkedInAccountStatus" RENAME TO "LinkedInAccountStatus_old";
CREATE TYPE "LinkedInAccountStatus" AS ENUM (
  'pending', 'running', 'disconnected', 'errored', 'partial', 'degraded', 'removed',
  'recorded', 'inactive'
);
ALTER TABLE "linkedin_accounts" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "linkedin_accounts"
  ALTER COLUMN "status" TYPE "LinkedInAccountStatus"
  USING ("status"::text::"LinkedInAccountStatus");
ALTER TABLE "linkedin_accounts" ALTER COLUMN "status" SET DEFAULT 'pending';
DROP TYPE "LinkedInAccountStatus_old";

-- 2) linkedin_accounts: Unipile identity, claim and lifecycle fields
ALTER TABLE "linkedin_accounts" ALTER COLUMN "ownerId" DROP NOT NULL;
ALTER TABLE "linkedin_accounts" ALTER COLUMN "profileUrl" DROP NOT NULL;
ALTER TABLE "linkedin_accounts" ADD COLUMN "claimedViaStateId" TEXT;
ALTER TABLE "linkedin_accounts" ADD COLUMN "unipileAccountId" TEXT;
ALTER TABLE "linkedin_accounts" ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'linkedin';
ALTER TABLE "linkedin_accounts" ADD COLUMN "productsJson" JSONB;
ALTER TABLE "linkedin_accounts" ADD COLUMN "requestedProducts" JSONB;
ALTER TABLE "linkedin_accounts" ADD COLUMN "authMethodsJson" JSONB;
ALTER TABLE "linkedin_accounts" ADD COLUMN "connectionMethod" TEXT NOT NULL DEFAULT 'hosted_auth';
ALTER TABLE "linkedin_accounts" ADD COLUMN "isLocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "linkedin_accounts" ADD COLUMN "lastError" TEXT;
ALTER TABLE "linkedin_accounts" ADD COLUMN "lastEventAt" TIMESTAMP(3);
ALTER TABLE "linkedin_accounts" ADD COLUMN "connectedAt" TIMESTAMP(3);
ALTER TABLE "linkedin_accounts" ADD COLUMN "lastSyncedAt" TIMESTAMP(3);
ALTER TABLE "linkedin_accounts" ADD COLUMN "pausedAt" TIMESTAMP(3);
ALTER TABLE "linkedin_accounts" ADD COLUMN "pauseReason" TEXT;
ALTER TABLE "linkedin_accounts" ADD COLUMN "disconnectedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "linkedin_accounts_unipileAccountId_key"
  ON "linkedin_accounts"("unipileAccountId");
CREATE UNIQUE INDEX "linkedin_accounts_claimedViaStateId_key"
  ON "linkedin_accounts"("claimedViaStateId");
CREATE INDEX "linkedin_accounts_ownerId_status_idx"
  ON "linkedin_accounts"("ownerId", "status");

-- 3) Single-use auth state for Hosted Auth (nonce stored hashed)
CREATE TABLE "LinkedInAuthState" (
    "id" TEXT NOT NULL,
    "nonceHash" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "targetAccountId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "consumedBy" TEXT,
    "claimedAccountId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LinkedInAuthState_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LinkedInAuthState_nonceHash_key" ON "LinkedInAuthState"("nonceHash");
CREATE UNIQUE INDEX "LinkedInAuthState_claimedAccountId_key" ON "LinkedInAuthState"("claimedAccountId");
CREATE INDEX "LinkedInAuthState_ownerId_expiresAt_idx" ON "LinkedInAuthState"("ownerId", "expiresAt");
CREATE INDEX "LinkedInAuthState_expiresAt_idx" ON "LinkedInAuthState"("expiresAt");

ALTER TABLE "LinkedInAuthState" ADD CONSTRAINT "LinkedInAuthState_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4) Daily operation counters per connected account
CREATE TABLE "LinkedInAccountUsage" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "operationType" TEXT NOT NULL,
    "usageDate" DATE NOT NULL,
    "operationCount" INTEGER NOT NULL DEFAULT 0,
    "lastOperationAt" TIMESTAMP(3),
    "lastRateLimitJson" JSONB,

    CONSTRAINT "LinkedInAccountUsage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LinkedInAccountUsage_accountId_operationType_usageDate_key"
  ON "LinkedInAccountUsage"("accountId", "operationType", "usageDate");
CREATE INDEX "LinkedInAccountUsage_accountId_usageDate_idx"
  ON "LinkedInAccountUsage"("accountId", "usageDate");

ALTER TABLE "LinkedInAccountUsage" ADD CONSTRAINT "LinkedInAccountUsage_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "linkedin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5) Webhook inbox: signature result + idempotency by external event id
CREATE TABLE "LinkedInWebhookEvent" (
    "id" TEXT NOT NULL,
    "externalEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "accountId" TEXT,
    "linkedInAccountId" TEXT,
    "payloadJson" JSONB NOT NULL,
    "signatureOk" BOOLEAN NOT NULL DEFAULT false,
    "processingStatus" TEXT NOT NULL DEFAULT 'received',
    "error" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "LinkedInWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LinkedInWebhookEvent_externalEventId_key"
  ON "LinkedInWebhookEvent"("externalEventId");
CREATE INDEX "LinkedInWebhookEvent_eventType_receivedAt_idx"
  ON "LinkedInWebhookEvent"("eventType", "receivedAt");
CREATE INDEX "LinkedInWebhookEvent_linkedInAccountId_receivedAt_idx"
  ON "LinkedInWebhookEvent"("linkedInAccountId", "receivedAt");

ALTER TABLE "LinkedInWebhookEvent" ADD CONSTRAINT "LinkedInWebhookEvent_linkedInAccountId_fkey"
  FOREIGN KEY ("linkedInAccountId") REFERENCES "linkedin_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 6) Audit log: link rows to actors, entities and redacted metadata
ALTER TABLE "AuditLog" ADD COLUMN "actorId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN "actorType" TEXT NOT NULL DEFAULT 'user';
ALTER TABLE "AuditLog" ADD COLUMN "entityId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN "metaJson" JSONB;

CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
