import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

const departmentSchema = z.object({
  name: z.string().min(2, "Inserisci il nome del reparto"),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Colore non valido"),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }
    if (session.role !== "CLINIC_ADMIN") {
      return NextResponse.json(
        { error: "Solo l'amministratore può creare nuovi reparti." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = departmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati reparto non validi" },
        { status: 400 }
      );
    }

    const department = await prisma.department.create({
      data: {
        clinicId: session.clinicId,
        name: parsed.data.name.trim(),
        color: parsed.data.color,
      },
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "DEPARTMENT_CREATED",
      entityType: "Department",
      entityId: department.id,
      ipAddress,
    });

    return NextResponse.json({ department });
  } catch (err) {
    console.error("Errore creazione reparto:", err);
    return NextResponse.json(
      { error: "Errore interno durante la creazione del reparto." },
      { status: 500 }
    );
  }
}
