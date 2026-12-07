import { checkRateLimit } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const _rlIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const _rl = checkRateLimit(`${_rlIp}:src/app/api/auth/logout/route.ts`, 8, 15 * 60 * 1000);
  if (!_rl.allowed) {
    return NextResponse.json(
      { error: `Troppi tentativi ravvicinati. Riprova tra ${_rl.retryAfterSeconds} secondi.` },
      { status: 429 }
    );
  }
  const session = await getSession();
  if (session) {
    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "LOGOUT",
      entityType: "User",
      entityId: session.userId,
      ipAddress,
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ success: true });
}
