import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    if (session) {
      await writeAuditLog({
        clinicId: session.clinicId,
        userId: session.userId,
        userRole: session.role,
        action: "SESSION_LOCKED_OR_IDLE_LOGOUT",
        entityType: "User",
        entityId: session.userId,
        ipAddress,
      });
    }

    const cookieStore = await cookies();
    for (const cookie of cookieStore.getAll()) {
      cookieStore.delete(cookie.name);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
