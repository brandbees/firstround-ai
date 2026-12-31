import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { writeAudit } from "@/lib/audit";
import { moduleGate } from "@/lib/linkedin/guards";
import { isSourcedStatus } from "@/lib/linkedin/sourcing";
import { prisma } from "@/lib/prisma";
import { linkedinSearchEnabled } from "@/lib/unipile/config";

const bodySchema = z.object({ status: z.enum(["new", "kept", "rejected"]) });

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const gate = moduleGate({ requireApi: false });
  if (gate) return gate;

  if (!linkedinSearchEnabled()) {
    return NextResponse.json(
      { error: "LinkedIn sourcing is switched off on this environment" },
      { status: 403 },
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isSourcedStatus(parsed.data.status)) {
    return NextResponse.json({ error: "Unknown candidate status" }, { status: 400 });
  }

  const { id } = await ctx.params;
  const candidate = await prisma.sourcedCandidate.findUnique({ where: { id } });
  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }
  const role = await prisma.role.findUnique({ where: { id: candidate.roleId } });
  if (!role || role.ownerId !== session.user.id) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }

  const updated = await prisma.sourcedCandidate.update({
    where: { id: candidate.id },
    data: { status: parsed.data.status },
  });
  await writeAudit({
    actor: session.user.id,
    action: "linkedin.candidate_status",
    entity: "SourcedCandidate",
    entityId: candidate.id,
    meta: { status: parsed.data.status },
  });

  return NextResponse.json({ id: updated.id, status: updated.status });
}
