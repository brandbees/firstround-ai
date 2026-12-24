-- CreateEnum
CREATE TYPE "LinkedInAccountStatus" AS ENUM ('recorded', 'inactive');

-- CreateTable
CREATE TABLE "linkedin_accounts" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "profileUrl" TEXT NOT NULL,
    "linkedinMemberId" TEXT,
    "status" "LinkedInAccountStatus" NOT NULL DEFAULT 'recorded',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "linkedin_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "linkedin_accounts_linkedinMemberId_key" ON "linkedin_accounts"("linkedinMemberId");

-- CreateIndex
CREATE INDEX "linkedin_accounts_ownerId_idx" ON "linkedin_accounts"("ownerId");

-- AddForeignKey
ALTER TABLE "linkedin_accounts" ADD CONSTRAINT "linkedin_accounts_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
