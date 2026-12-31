import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";
import { UnipileError } from "@/lib/unipile/errors";

/**
 * Circuit breaker: when Unipile reports the LinkedIn connection itself is dead
 * (or LinkedIn restricted the session), stop every call on that account and
 * surface "Reconnect required" instead of retrying into a restriction.
 */
export async function pauseAccountIfVendorFailed(
  accountId: string | null | undefined,
  error: unknown,
) {
  if (!accountId) return;
  const fatal = error instanceof UnipileError && (error.requiresReconnect || error.status === 401);
  if (!fatal) return;

  try {
    await prisma.linkedInAccount.update({
      where: { id: accountId },
      data: {
        status: "disconnected",
        pausedAt: new Date(),
        pauseReason: "vendor",
        lastError: error.type,
        lastEventAt: new Date(),
      },
    });
    logEvent("warn", "linkedin.account_auto_paused", { accountId, type: error.type });
  } catch {
    // Never let the breaker itself break the request.
  }
}
