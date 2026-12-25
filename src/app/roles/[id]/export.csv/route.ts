import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { csvCell, loadShortlist } from "@/lib/shortlist-query";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Sign in required", { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    select: { id: true, slug: true, ownerId: true },
  });
  if (!role || role.ownerId !== session.user.id) {
    return new Response("Role not found", { status: 404 });
  }

  const rows = [...(await loadShortlist(role.id))].sort((left, right) => {
    const leftScore = left.totalScore ?? -1;
    const rightScore = right.totalScore ?? -1;
    if (rightScore !== leftScore) return rightScore - leftScore;
    return left.name.localeCompare(right.name);
  });

  const header = [
    "rank",
    "name",
    "email",
    "linkedin_url",
    "status",
    "score",
    "red_flags",
    "summary",
    "highlight",
    "duration_sec",
    "ended_at",
  ];
  const lines = [
    header.join(","),
    ...rows.map((row, index) =>
      [
        csvCell(index + 1),
        csvCell(row.name),
        csvCell(row.email),
        csvCell(row.linkedinUrl),
        csvCell(row.status),
        csvCell(row.totalScore),
        csvCell(row.redFlags.join("; ")),
        csvCell(row.summary),
        csvCell(row.quote),
        csvCell(row.durationSec),
        csvCell(row.endedAt),
      ].join(","),
    ),
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${role.slug}-shortlist.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
