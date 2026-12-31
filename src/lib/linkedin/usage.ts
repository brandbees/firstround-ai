import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export { dailyProfileCap, dailySearchCap } from "./caps";

function utcDay(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Today's counted operations for one account. */
export async function countToday(accountId: string, operationType: string) {
  const row = await prisma.linkedInAccountUsage.findUnique({
    where: {
      accountId_operationType_usageDate: { accountId, operationType, usageDate: utcDay() },
    },
  });
  return row?.operationCount ?? 0;
}

/**
 * Daily counter per account and operation. Phase 1 only records account-scope
 * calls; profile/search/invite counters arrive with those features.
 */
export async function recordOperation(
  accountId: string,
  operationType: string,
  rateLimit?: Prisma.InputJsonValue,
) {
  const usageDate = utcDay();
  try {
    await prisma.linkedInAccountUsage.upsert({
      where: {
        accountId_operationType_usageDate: { accountId, operationType, usageDate },
      },
      update: {
        operationCount: { increment: 1 },
        lastOperationAt: new Date(),
        ...(rateLimit !== undefined ? { lastRateLimitJson: rateLimit } : {}),
      },
      create: {
        accountId,
        operationType,
        usageDate,
        operationCount: 1,
        lastOperationAt: new Date(),
        ...(rateLimit !== undefined ? { lastRateLimitJson: rateLimit } : {}),
      },
    });
  } catch {
    // Usage accounting must never break the request it is counting.
  }
}

export async function todayUsage(accountId: string) {
  const rows = await prisma.linkedInAccountUsage.findMany({
    where: { accountId, usageDate: utcDay() },
  });
  return rows.map((row) => ({
    operationType: row.operationType,
    count: row.operationCount,
    lastOperationAt: row.lastOperationAt?.toISOString() ?? null,
  }));
}
