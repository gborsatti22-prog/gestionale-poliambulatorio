import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

const createMachineSchema = z.object({
  name: z.string().min(2, "Inserisci il nome del macchinario"),
  serialNumber: z.string().optional(),
  departmentIds: z.array(z.string()).min(1, "Assegna il macchinario ad almeno un reparto"),
});

const updateMachineSchema = z.object({
  machineId: z.string().uuid(),
  isActive: z.boolean().optional(),
  departmentIds: z.array(z.string()).min(1).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified || session.role !== "CLINIC_ADMIN") {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = createMachineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati macchinario non validi" },
        { status: 400 }
      );
    }

    const validDepartments = await prisma.department.findMany({
      where: {
        clinicId: session.clinicId,
        id: { in: parsed.data.departmentIds },
      },
      select: { id: true },
    });

    if (validDepartments.length === 0) {
      return NextResponse.json(
        { error: "Seleziona almeno un reparto valido." },
        { status: 400 }
      );
    }

    const machine = await prisma.machine.create({
      data: {
        clinicId: session.clinicId,
        name: parsed.data.name.trim(),
        serialNumber: parsed.data.serialNumber?.trim() || null,
        departments: {
          create: validDepartments.map((d) => ({
            departmentId: d.id,
          })),
        },
      },
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "MACHINE_CREATED",
      entityType: "Machine",
      entityId: machine.id,
      ipAddress,
    });

    return NextResponse.json({ machine });
  } catch (err) {
    console.error("Errore creazione macchinario:", err);
    return NextResponse.json(
      { error: "Errore interno durante la creazione del macchinario." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified || session.role !== "CLINIC_ADMIN") {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = updateMachineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dati non validi" }, { status: 400 });
    }

    const existing = await prisma.machine.findFirst({
      where: { id: parsed.data.machineId, clinicId: session.clinicId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Macchinario non trovato" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      if (typeof parsed.data.isActive === "boolean") {
        await tx.machine.update({
          where: { id: existing.id },
          data: { isActive: parsed.data.isActive },
        });
      }

      if (parsed.data.departmentIds) {
        const validDepts = await tx.department.findMany({
          where: {
            clinicId: session.clinicId,
            id: { in: parsed.data.departmentIds },
          },
          select: { id: true },
        });

        await tx.departmentMachine.deleteMany({
          where: { machineId: existing.id },
        });

        await tx.departmentMachine.createMany({
          data: validDepts.map((d) => ({
            machineId: existing.id,
            departmentId: d.id,
          })),
        });
      }
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "MACHINE_UPDATED",
      entityType: "Machine",
      entityId: existing.id,
      ipAddress,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Errore aggiornamento macchinario:", err);
    return NextResponse.json(
      { error: "Errore interno durante l'aggiornamento del macchinario." },
      { status: 500 }
    );
  }
}
