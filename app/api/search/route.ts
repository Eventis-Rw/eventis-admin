import { NextResponse, type NextRequest } from "next/server";

import { runGlobalSearch } from "@/lib/eventis/search";
import { isAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }
  if (!isAdmin(session.user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const query = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (query.length < 2) {
    return NextResponse.json({
      query,
      users: [],
      organisers: [],
      events: [],
      totals: { users: 0, organisers: 0, events: 0, all: 0 },
    });
  }

  const results = await runGlobalSearch({
    userId: session.user.id,
    token: session.token,
    query,
    limits: { users: 4, organisers: 3, events: 4 },
  });

  return NextResponse.json(results);
}
