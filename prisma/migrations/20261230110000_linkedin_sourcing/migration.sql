-- Phase 2: LinkedIn sourcing (search runs + sourced candidates)

CREATE TABLE "LinkedInSearchRun" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "keywords" TEXT NOT NULL,
    "networkDistanceJson" JSONB,
    "cursor" TEXT,
    "pagesFetched" INTEGER NOT NULL DEFAULT 0,
    "resultCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'running',
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LinkedInSearchRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LinkedInSearchRun_roleId_createdAt_idx"
  ON "LinkedInSearchRun"("roleId", "createdAt");

ALTER TABLE "LinkedInSearchRun" ADD CONSTRAINT "LinkedInSearchRun_roleId_fkey"
  FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LinkedInSearchRun" ADD CONSTRAINT "LinkedInSearchRun_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "linkedin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LinkedInSearchRun" ADD CONSTRAINT "LinkedInSearchRun_requestedById_fkey"
  FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SourcedCandidate" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "searchRunId" TEXT,
    "providerUserId" TEXT NOT NULL,
    "publicIdentifier" TEXT,
    "profileUrl" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "headline" TEXT,
    "location" TEXT,
    "profileJson" JSONB,
    "profileFetchedAt" TIMESTAMP(3),
    "fitScore" INTEGER,
    "fitEvidenceJson" JSONB,
    "status" TEXT NOT NULL DEFAULT 'new',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourcedCandidate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SourcedCandidate_roleId_providerUserId_key"
  ON "SourcedCandidate"("roleId", "providerUserId");
CREATE INDEX "SourcedCandidate_roleId_status_idx"
  ON "SourcedCandidate"("roleId", "status");
CREATE INDEX "SourcedCandidate_searchRunId_idx"
  ON "SourcedCandidate"("searchRunId");

ALTER TABLE "SourcedCandidate" ADD CONSTRAINT "SourcedCandidate_roleId_fkey"
  FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SourcedCandidate" ADD CONSTRAINT "SourcedCandidate_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "linkedin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SourcedCandidate" ADD CONSTRAINT "SourcedCandidate_searchRunId_fkey"
  FOREIGN KEY ("searchRunId") REFERENCES "LinkedInSearchRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
