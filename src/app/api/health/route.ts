import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  linkedinModuleEnabled,
  linkedinSearchEnabled,
  linkedinSendEnabled,
  unipileApiConfigured,
  unipileWebhookSecret,
} from "@/lib/unipile/config";

export async function GET() {
  await prisma.$queryRaw`SELECT 1`;
  const turn = Boolean(
    process.env.TURN_URLS?.trim() && process.env.TURN_USERNAME?.trim() && process.env.TURN_CREDENTIAL?.trim(),
  );
  const linkedin = {
    moduleEnabled: linkedinModuleEnabled(),
    apiConfigured: unipileApiConfigured(),
    webhookConfigured: Boolean(unipileWebhookSecret()),
    searchEnabled: linkedinSearchEnabled(),
    sendEnabled: linkedinSendEnabled(),
  };
  return NextResponse.json({ ok: true, turn, linkedin });
}
