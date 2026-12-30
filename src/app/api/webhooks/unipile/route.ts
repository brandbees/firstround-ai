import type { Prisma } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { handleWebhookEvent } from "@/lib/linkedin/webhook-handler";
import { logEvent } from "@/lib/log";
import { prisma } from "@/lib/prisma";
import { unipileWebhookSecret } from "@/lib/unipile/config";
import { readWebhookEvent } from "@/lib/unipile/types";
import { SIGNATURE_HEADER, verifySignature } from "@/lib/unipile/webhooks";

/**
 * Unipile Realtime webhook. Public route:
 * - authenticity is verified with HMAC-SHA256 over the exact request bytes;
 * - delivery is idempotent on the vendor event id;
 * - we always answer 2xx quickly so Unipile stops retrying.
 */
export async function POST(request: Request) {
  const rawBytes = Buffer.from(await request.arrayBuffer());
  const verified = verifySignature({
    rawBody: rawBytes,
    header: request.headers.get(SIGNATURE_HEADER),
    secret: unipileWebhookSecret(),
  });

  if (!verified.ok) {
    logEvent("warn", "unipile.webhook_rejected", { reason: verified.reason });
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBytes.toString("utf8"));
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const event = readWebhookEvent(json);
  if (!event) {
    return NextResponse.json({ error: "Unsupported payload" }, { status: 400 });
  }

  const duplicate = await prisma.linkedInWebhookEvent.findUnique({
    where: { externalEventId: event.id },
  });
  if (duplicate) {
    return NextResponse.json({ received: true });
  }

  let rowId: string;
  try {
    const row = await prisma.linkedInWebhookEvent.create({
      data: {
        externalEventId: event.id,
        eventType: event.type,
        accountId: event.accountId,
        payloadJson: json as Prisma.InputJsonValue,
        signatureOk: true,
        processingStatus: "received",
      },
    });
    rowId = row.id;
  } catch {
    // Concurrent duplicate delivery: the unique index already holds the event.
    return NextResponse.json({ received: true });
  }

  try {
    const result = await handleWebhookEvent(event);
    await prisma.linkedInWebhookEvent.update({
      where: { id: rowId },
      data: { processingStatus: result, processedAt: new Date() },
    });
  } catch (error) {
    logEvent("error", "unipile.webhook_failed", {
      eventType: event.type,
      message: error instanceof Error ? error.message : "unknown",
    });
    await prisma.linkedInWebhookEvent
      .update({
        where: { id: rowId },
        data: {
          processingStatus: "failed",
          error: error instanceof Error ? error.message.slice(0, 300) : "unknown",
          processedAt: new Date(),
        },
      })
      .catch(() => undefined);
  }

  return NextResponse.json({ received: true });
}
