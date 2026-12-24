import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { loadDesk, parseDeskFilters } from "@/lib/desk-query";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const url = new URL(request.url);
  const filters = parseDeskFilters({
    q: url.searchParams.get("q"),
    status: url.searchParams.get("status"),
    mode: url.searchParams.get("mode"),
    page: url.searchParams.get("page"),
  });

  return NextResponse.json(await loadDesk(session.user.id, filters));
}
