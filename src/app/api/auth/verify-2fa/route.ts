import { checkRateLimit } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession, setSessionCookie } from "@/lib/session";
import { decryptText } from "@/lib/crypto";
import { verifyTotpCode } from "@/lib/totp";
import { writeAuditLog } from "@/lib/audit";

const verifySchema = z.object({
  code: z.string().min(6, "Inserisci il codice a 6 cifre"),
});

export async function POST(req: NextRequest) {
  const _rlIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const _rl = checkRateLimit(`${_rlIp}:src/app/api/auth/verify-2fa/route.ts`, 8, 15 * 60 * 1000);
  if (!_rl.allowed) {
    return NextResponse.json(
      { error: `Troppi tentativi ravvicinati. Riprova tra ${_rl.retryAfterSeconds} secondi.` },
      { status: 429 }
    );
  }
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: "Sessione scaduta. Ripeti l'accesso." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Inserisci un codice OTP valido a 6 cifre." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
    });

    if (!user || !user.totpSecretEncrypted) {
      return NextResponse.json(
        { error: "Configurazione 2FA non trovata." },
        { status: 400 }
      );
    }

    const secret = decryptText(user.totpSecretEncrypted);
    const isValid = verifyTotpCode(parsed.data.code, secret);

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    if (!isValid) {
      await writeAuditLog({
        clinicId: user.clinicId,
        userId: user.id,
        userRole: user.role,
        action: "2FA_VERIFICATION_FAILED",
        entityType: "User",
        entityId: user.id,
        ipAddress,
      });
      return NextResponse.json(
        { error: "Codice 2FA errato o scaduto. Riprova con il codice attuale." },
        { status: 401 }
      );
    }

    if (!user.totpEnabled) {
      await prisma.user.update({
        where: { id: user.id },
        data: { totpEnabled: true },
      });
    }

    await writeAuditLog({
      clinicId: user.clinicId,
      userId: user.id,
      userRole: user.role,
      action: user.totpEnabled ? "LOGIN_2FA_SUCCESS" : "2FA_ENABLED_AND_LOGIN",
      entityType: "User",
      entityId: user.id,
      ipAddress,
    });

    await setSessionCookie({
      userId: user.id,
      clinicId: user.clinicId,
      role: user.role,
      twoFactorVerified: true,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Errore verifica 2FA:", err);
    return NextResponse.json(
      { error: "Errore interno durante la verifica 2FA." },
      { status: 500 }
    );
  }
}
