import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { moduleGate } from "@/lib/linkedin/guards";
import { resolveCandidateNames } from "@/lib/linkedin/names";
import { logEvent } from "@/lib/log";
import { linkedinSearchEnabled } from "@/lib/unipile/config";

const bodySchema = z.object({
  roleId: z.string().min(1),
  limit: z.number().int().min(1).max(10).optional(),
});

/**
 * Resolves masked search names ("LinkedIn Member") from the full profile.
 * One profile read per second, so the batch size is capped at 10.
 */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const gate = moduleGate();
  if (gate) return gate;

  if (!linkedinSearchEnabled()) {
    return NextResponse.json(
      { error: "LinkedIn sourcing is switched off on this environment" },
      { status: 403 },
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Pick a role first" }, { status: 400 });
  }

  try {
    const result = await resolveCandidateNames({
      roleId: parsed.data.roleId,
      ownerId: session.user.id,
      limit: parsed.data.limit ?? 10,
    });
    if (!result.ok) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    logEvent("warn", "linkedin.resolve_names_failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: "Could not resolve names right now" }, { status: 502 });
  }
}
