-- AlterTable
ALTER TABLE "Role" ADD COLUMN "interviewMinutes" INTEGER NOT NULL DEFAULT 15;

-- AlterTable
ALTER TABLE "InterviewSession" ADD COLUMN "capSeconds" INTEGER;
