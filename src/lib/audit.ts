import type { Prisma } from "@/generated/prisma/client";
import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";

export type AuditActorType = "user" | "system" | "webhook";

export type AuditInput = {
  actor: string;
  actorType?: AuditActorType;
  action: string;
  entity: string;
  entityId?: string | null;
  meta?: Prisma.InputJsonValue;
};

/**
 * Appends to the shared AuditLog table. Never throws: a failed audit write must
 * not break the caller, but it is logged so ops can see the gap.
 */
export async function writeAudit(input: AuditInput) {
  const actorType = input.actorType ?? "user";
  try {
    await prisma.auditLog.create({
      data: {
        actor: input.actor,
        actorId: actorType === "user" ? input.actor : null,
        actorType,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        metaJson: input.meta ?? undefined,
      },
    });
  } catch (error) {
    logEvent("error", "audit.write_failed", {
      action: input.action,
      entity: input.entity,
      message: error instanceof Error ? error.message : "unknown",
    });
  }
}
