import { checkRateLimit } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { encryptText } from "@/lib/crypto";
import { buildTotpUri, generateTotpSecret } from "@/lib/totp";
import { setSessionCookie } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

const registerSchema = z.object({
  clinicName: z.string().min(2, "Inserisci il nome del poliambulatorio"),
  clinicEmail: z.string().email("Email struttura non valida"),
  clinicPhone: z.string().optional(),
  firstName: z.string().min(2, "Inserisci il nome"),
  lastName: z.string().min(2, "Inserisci il cognome"),
  email: z.string().email("Email personale non valida"),
  password: z
    .string()
    .min(10, "La password deve contenere almeno 10 caratteri per conformità GDPR"),
  privacyAccepted: z.literal(true, {
    errorMap: () => ({ message: "Devi accettare l'informativa privacy e il DPA" }),
  }),
});

export async function POST(req: NextRequest) {
  const _rlIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const _rl = checkRateLimit(`${_rlIp}:src/app/api/auth/register/route.ts`, 8, 15 * 60 * 1000);
  if (!_rl.allowed) {
    return NextResponse.json(
      { error: `Troppi tentativi ravvicinati. Riprova tra ${_rl.retryAfterSeconds} secondi.` },
      { status: 429 }
    );
  }
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedClinicEmail = data.clinicEmail.trim().toLowerCase();
    const normalizedUserEmail = data.email.trim().toLowerCase();

    const existingClinic = await prisma.clinic.findUnique({
      where: { email: normalizedClinicEmail },
    });
    if (existingClinic) {
      return NextResponse.json(
        { error: "Esiste già un poliambulatorio registrato con questa email." },
        { status: 409 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedUserEmail },
    });
    if (existingUser) {
      return NextResponse.json(
        { error: "Questa email utente è già registrata nel sistema." },
        { status: 409 }
      );
    }

    const totpSecret = generateTotpSecret();
    const totpSecretEncrypted = encryptText(totpSecret);
    const passwordHash = hashPassword(data.password);

    const { clinic, adminUser } = await prisma.$transaction(async (tx) => {
      const clinic = await tx.clinic.create({
        data: {
          name: data.clinicName.trim(),
          email: normalizedClinicEmail,
          phone: data.clinicPhone?.trim() || null,
        },
      });

      const adminUser = await tx.user.create({
        data: {
          clinicId: clinic.id,
          email: normalizedUserEmail,
          passwordHash,
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          role: "CLINIC_ADMIN",
          totpSecretEncrypted,
          totpEnabled: false,
        },
      });

      return { clinic, adminUser };
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: clinic.id,
      userId: adminUser.id,
      userRole: adminUser.role,
      action: "CLINIC_REGISTERED",
      entityType: "Clinic",
      entityId: clinic.id,
      ipAddress,
    });

    await setSessionCookie({
      userId: adminUser.id,
      clinicId: clinic.id,
      role: "CLINIC_ADMIN",
      twoFactorVerified: false,
    });

    const otpauthUri = buildTotpUri(
      adminUser.email,
      totpSecret,
      clinic.name
    );
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
      width: 220,
      margin: 2,
    });

    return NextResponse.json({
      requires2FASetup: true,
      qrCodeDataUrl,
      manualSecret: totpSecret,
      clinicName: clinic.name,
    });
  } catch (err) {
    console.error("Errore registrazione:", err);
    return NextResponse.json(
      { error: "Errore interno durante la registrazione." },
      { status: 500 }
    );
  }
}
