import { checkRateLimit } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { decryptText, encryptText } from "@/lib/crypto";
import { buildTotpUri, generateTotpSecret } from "@/lib/totp";
import { setSessionCookie } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

const loginSchema = z.object({
  email: z.string().email("Email non valida"),
  password: z.string().min(1, "Inserisci la password"),
});

export async function POST(req: NextRequest) {
  const _rlIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const _rl = checkRateLimit(`${_rlIp}:src/app/api/auth/login/route.ts`, 8, 15 * 60 * 1000);
  if (!_rl.allowed) {
    return NextResponse.json(
      { error: `Troppi tentativi ravvicinati. Riprova tra ${_rl.retryAfterSeconds} secondi.` },
      { status: 429 }
    );
  }
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Credenziali non valide." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      include: { clinic: true },
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    if (!user || !user.isActive || !verifyPassword(parsed.data.password, user.passwordHash)) {
      if (user) {
        await writeAuditLog({
          clinicId: user.clinicId,
          userId: user.id,
          userRole: user.role,
          action: "LOGIN_FAILED",
          entityType: "User",
          entityId: user.id,
          ipAddress,
        });
      }
      return NextResponse.json(
        { error: "Email o password non corretti." },
        { status: 401 }
      );
    }

    await setSessionCookie({
      userId: user.id,
      clinicId: user.clinicId,
      role: user.role,
      twoFactorVerified: false,
    });

    if (!user.totpEnabled || !user.totpSecretEncrypted) {
      const secret = user.totpSecretEncrypted
        ? decryptText(user.totpSecretEncrypted)
        : generateTotpSecret();

      if (!user.totpSecretEncrypted) {
        await prisma.user.update({
          where: { id: user.id },
          data: { totpSecretEncrypted: encryptText(secret) },
        });
      }

      const otpauthUri = buildTotpUri(user.email, secret, user.clinic.name);
      const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
        width: 220,
        margin: 2,
      });

      return NextResponse.json({
        requires2FASetup: true,
        qrCodeDataUrl,
        manualSecret: secret,
        clinicName: user.clinic.name,
      });
    }

    return NextResponse.json({
      requires2FAVerification: true,
      clinicName: user.clinic.name,
    });
  } catch (err) {
    console.error("Errore login:", err);
    return NextResponse.json(
      { error: "Errore durante l'autenticazione." },
      { status: 500 }
    );
  }
}
