import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { hashPassword } from "@/lib/password";
import { writeAuditLog } from "@/lib/audit";

const staffSchema = z.object({
  firstName: z.string().min(2, "Inserisci il nome"),
  lastName: z.string().min(2, "Inserisci il cognome"),
  email: z.string().email("Email non valida"),
  password: z.string().min(10, "La password iniziale deve avere almeno 10 caratteri"),
  role: z.enum(["CLINIC_ADMIN", "DOCTOR", "STAFF"]),
  departmentIds: z.array(z.string()).default([]),
  initialServiceName: z.string().optional(),
  initialHourlyRateEuro: z.number().nonnegative().optional(),
  initialDefaultMinutes: z.number().int().min(5).max(480).optional(),
  initialIsVatExempt: z.boolean().optional(),
});

const updateStaffSchema = z.object({
  userId: z.string().uuid("ID collaboratore non valido"),
  firstName: z.string().min(2, "Inserisci il nome"),
  lastName: z.string().min(2, "Inserisci il cognome"),
  email: z.string().email("Email non valida"),
  role: z.enum(["CLINIC_ADMIN", "DOCTOR", "STAFF"]),
  departmentIds: z.array(z.string()).default([]),
  newPassword: z.string().optional(),
  reset2FA: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }
    if (session.role !== "CLINIC_ADMIN") {
      return NextResponse.json(
        { error: "Solo l'amministratore può registrare nuovi collaboratori." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = staffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati collaboratore non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedEmail = data.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Esiste già un utente con questa email." },
        { status: 409 }
      );
    }

    const validDepartments = await prisma.department.findMany({
      where: {
        clinicId: session.clinicId,
        id: { in: data.departmentIds },
      },
      select: { id: true },
    });

    const newUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          clinicId: session.clinicId,
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          email: normalizedEmail,
          passwordHash: hashPassword(data.password),
          role: data.role,
          totpEnabled: false,
          departments: {
            create: validDepartments.map((d) => ({
              departmentId: d.id,
            })),
          },
        },
      });

      if (
        data.initialServiceName &&
        data.initialServiceName.trim().length > 0 &&
        typeof data.initialHourlyRateEuro === "number"
      ) {
        await tx.serviceRate.create({
          data: {
            userId: user.id,
            serviceName: data.initialServiceName.trim(),
            hourlyRateCents: Math.round(data.initialHourlyRateEuro * 100),
            defaultMinutes: data.initialDefaultMinutes ?? 30,
            isVatExempt: data.initialIsVatExempt ?? true,
          },
        });
      }

      return user;
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "STAFF_USER_CREATED",
      entityType: "User",
      entityId: newUser.id,
      ipAddress,
    });

    return NextResponse.json({ userId: newUser.id });
  } catch (err) {
    console.error("Errore creazione collaboratore:", err);
    return NextResponse.json(
      { error: "Errore interno durante la creazione del collaboratore." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }
    if (session.role !== "CLINIC_ADMIN") {
      return NextResponse.json(
        { error: "Solo l'amministratore può modificare i profili dei collaboratori." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati di aggiornamento non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    if (data.newPassword && data.newPassword.trim().length > 0 && data.newPassword.trim().length < 10) {
      return NextResponse.json(
        { error: "La nuova password deve contenere almeno 10 caratteri." },
        { status: 400 }
      );
    }

    const targetUser = await prisma.user.findFirst({
      where: { id: data.userId, clinicId: session.clinicId },
    });

    if (!targetUser) {
      return NextResponse.json(
        { error: "Collaboratore non trovato." },
        { status: 404 }
      );
    }

    // Protezione contro auto-blocco dell'amministratore corrente
    if (targetUser.id === session.userId) {
      if (data.role !== "CLINIC_ADMIN") {
        return NextResponse.json(
          { error: "Non puoi rimuovere il ruolo di Amministratore dal tuo stesso account." },
          { status: 400 }
        );
      }
      if (data.isActive === false) {
        return NextResponse.json(
          { error: "Non puoi disattivare il tuo stesso account amministratore." },
          { status: 400 }
        );
      }
    }

    const normalizedEmail = data.email.trim().toLowerCase();
    if (normalizedEmail !== targetUser.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (emailTaken) {
        return NextResponse.json(
          { error: "Questa email è già associata a un altro utente." },
          { status: 409 }
        );
      }
    }

    const validDepartments = await prisma.department.findMany({
      where: {
        clinicId: session.clinicId,
        id: { in: data.departmentIds },
      },
      select: { id: true },
    });

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetUser.id },
        data: {
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          email: normalizedEmail,
          role: data.role,
          ...(typeof data.isActive === "boolean" ? { isActive: data.isActive } : {}),
          ...(data.newPassword && data.newPassword.trim().length >= 10
            ? { passwordHash: hashPassword(data.newPassword.trim()) }
            : {}),
          ...(data.reset2FA
            ? { totpEnabled: false, totpSecretEncrypted: null }
            : {}),
        },
      });

      await tx.userDepartment.deleteMany({
        where: { userId: targetUser.id },
      });

      if (validDepartments.length > 0) {
        await tx.userDepartment.createMany({
          data: validDepartments.map((d) => ({
            userId: targetUser.id,
            departmentId: d.id,
          })),
        });
      }
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    let auditAction = "STAFF_USER_UPDATED";
    if (data.isActive === false) auditAction = "STAFF_USER_DEACTIVATED";
    else if (data.reset2FA) auditAction = "STAFF_2FA_RESET";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: auditAction,
      entityType: "User",
      entityId: targetUser.id,
      ipAddress,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Errore aggiornamento collaboratore:", err);
    return NextResponse.json(
      { error: "Errore interno durante la modifica del collaboratore." },
      { status: 500 }
    );
  }
}
