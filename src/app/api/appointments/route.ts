import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

const createAppointmentSchema = z.object({
  departmentId: z.string().uuid("Seleziona un reparto valido"),
  professionalId: z.string().uuid("Seleziona un professionista valido"),
  patientId: z.string().uuid("Seleziona un paziente valido"),
  serviceRateId: z.string().uuid().optional().nullable(),
  machineId: z.string().uuid().optional().nullable(),
  startTime: z.string().datetime("Data/ora inizio non valida"),
  endTime: z.string().datetime("Data/ora fine non valida"),
  adminNotes: z.string().optional().nullable(),
  allowOverlap: z.boolean().default(false),
});

const updateAppointmentSchema = z.object({
  appointmentId: z.string().uuid("ID appuntamento non valido"),
  status: z
    .enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"])
    .optional(),
  departmentId: z.string().uuid().optional(),
  professionalId: z.string().uuid().optional(),
  machineId: z.string().uuid().optional().nullable(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  adminNotes: z.string().optional().nullable(),
  allowOverlap: z.boolean().default(false),
});

export interface OverlapConflict {
  type: "MACHINE" | "PROFESSIONAL" | "PATIENT";
  appointmentId: string;
  message: string;
}

function formatRomeTime(date: Date): string {
  return date.toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  });
}

async function detectOverlaps(params: {
  clinicId: string;
  startTime: Date;
  endTime: Date;
  professionalId: string;
  patientId: string;
  machineId?: string | null;
  excludeAppointmentId?: string;
}): Promise<OverlapConflict[]> {
  const {
    clinicId,
    startTime,
    endTime,
    professionalId,
    patientId,
    machineId,
    excludeAppointmentId,
  } = params;

  const orConditions: Record<string, unknown>[] = [
    { professionalId },
    { patientId },
  ];
  if (machineId) {
    orConditions.push({ machineId });
  }

  const overlapping = await prisma.appointment.findMany({
    where: {
      clinicId,
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
      startTime: { lt: endTime },
      endTime: { gt: startTime },
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      OR: orConditions,
    },
    include: {
      department: { select: { name: true } },
      professional: { select: { firstName: true, lastName: true } },
      patient: { select: { firstName: true, lastName: true } },
      machine: { select: { name: true } },
    },
  });

  const conflicts: OverlapConflict[] = [];

  for (const apt of overlapping) {
    const slotStr = `${formatRomeTime(apt.startTime)} - ${formatRomeTime(
      apt.endTime
    )}`;

    if (machineId && apt.machineId === machineId && apt.machine) {
      conflicts.push({
        type: "MACHINE",
        appointmentId: apt.id,
        message: `Macchinario "${apt.machine.name}" già impegnato in ${apt.department.name} (${slotStr}) con ${apt.professional.firstName} ${apt.professional.lastName}.`,
      });
    }

    if (apt.professionalId === professionalId) {
      conflicts.push({
        type: "PROFESSIONAL",
        appointmentId: apt.id,
        message: `Il collaboratore ${apt.professional.firstName} ${apt.professional.lastName} ha già un appuntamento in ${apt.department.name} (${slotStr}) con ${apt.patient.firstName} ${apt.patient.lastName}.`,
      });
    }

    if (apt.patientId === patientId) {
      conflicts.push({
        type: "PATIENT",
        appointmentId: apt.id,
        message: `Il paziente ${apt.patient.firstName} ${apt.patient.lastName} ha già una visita prenotata in ${apt.department.name} (${slotStr}).`,
      });
    }
  }

  return conflicts;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createAppointmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati appuntamento non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const start = new Date(data.startTime);
    const end = new Date(data.endTime);

    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      return NextResponse.json(
        { error: "L'orario di fine deve essere successivo all'orario di inizio." },
        { status: 400 }
      );
    }

    const [department, professional, patient, machine, serviceRate] =
      await Promise.all([
        prisma.department.findFirst({
          where: { id: data.departmentId, clinicId: session.clinicId },
        }),
        prisma.user.findFirst({
          where: {
            id: data.professionalId,
            clinicId: session.clinicId,
            isActive: true,
          },
        }),
        prisma.patientIdentity.findFirst({
          where: { id: data.patientId, clinicId: session.clinicId },
        }),
        data.machineId
          ? prisma.machine.findFirst({
              where: {
                id: data.machineId,
                clinicId: session.clinicId,
                isActive: true,
              },
            })
          : Promise.resolve(null),
        data.serviceRateId
          ? prisma.serviceRate.findFirst({
              where: {
                id: data.serviceRateId,
                userId: data.professionalId,
              },
            })
          : Promise.resolve(null),
      ]);

    if (!department || !professional || !patient) {
      return NextResponse.json(
        { error: "Reparto, collaboratore o paziente non validi per questa struttura." },
        { status: 404 }
      );
    }

    if (data.machineId && !machine) {
      return NextResponse.json(
        { error: "Il macchinario selezionato non è attivo o non esiste." },
        { status: 404 }
      );
    }

    const conflicts = await detectOverlaps({
      clinicId: session.clinicId,
      startTime: start,
      endTime: end,
      professionalId: professional.id,
      patientId: patient.id,
      machineId: machine?.id ?? null,
    });

    if (conflicts.length > 0 && !data.allowOverlap) {
      return NextResponse.json(
        {
          requiresOverlapConfirmation: true,
          conflicts,
          error: "Rilevata sovrapposizione di impegni nella fascia oraria selezionata.",
        },
        { status: 409 }
      );
    }

    const appointment = await prisma.appointment.create({
      data: {
        clinicId: session.clinicId,
        departmentId: department.id,
        professionalId: professional.id,
        patientId: patient.id,
        serviceRateId: serviceRate?.id ?? null,
        machineId: machine?.id ?? null,
        startTime: start,
        endTime: end,
        adminNotes: data.adminNotes?.trim() || null,
      },
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action:
        conflicts.length > 0
          ? "APPOINTMENT_CREATED_WITH_OVERLAP"
          : "APPOINTMENT_CREATED",
      entityType: "Appointment",
      entityId: appointment.id,
      ipAddress,
    });

    return NextResponse.json({ appointmentId: appointment.id });
  } catch (err) {
    console.error("Errore creazione appuntamento:", err);
    return NextResponse.json(
      { error: "Errore interno durante il salvataggio dell'appuntamento." },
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

    const body = await req.json();
    const parsed = updateAppointmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati aggiornamento non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const existing = await prisma.appointment.findFirst({
      where: { id: data.appointmentId, clinicId: session.clinicId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Appuntamento non trovato." },
        { status: 404 }
      );
    }

    const nextStart = data.startTime ? new Date(data.startTime) : existing.startTime;
    const nextEnd = data.endTime ? new Date(data.endTime) : existing.endTime;
    const nextDepartmentId = data.departmentId ?? existing.departmentId;
    const nextProfessionalId = data.professionalId ?? existing.professionalId;
    const nextMachineId =
      data.machineId !== undefined ? data.machineId : existing.machineId;
    const nextStatus = data.status ?? existing.status;

    if (nextEnd <= nextStart) {
      return NextResponse.json(
        { error: "L'orario di fine deve essere successivo all'orario di inizio." },
        { status: 400 }
      );
    }

    const isActiveStatus = nextStatus !== "CANCELLED" && nextStatus !== "NO_SHOW";

    if (isActiveStatus) {
      const conflicts = await detectOverlaps({
        clinicId: session.clinicId,
        startTime: nextStart,
        endTime: nextEnd,
        professionalId: nextProfessionalId,
        patientId: existing.patientId,
        machineId: nextMachineId,
        excludeAppointmentId: existing.id,
      });

      if (conflicts.length > 0 && !data.allowOverlap) {
        return NextResponse.json(
          {
            requiresOverlapConfirmation: true,
            conflicts,
            error: "La modifica genera una sovrapposizione con altri impegni.",
          },
          { status: 409 }
        );
      }
    }

    await prisma.appointment.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        departmentId: nextDepartmentId,
        professionalId: nextProfessionalId,
        machineId: nextMachineId,
        startTime: nextStart,
        endTime: nextEnd,
        ...(data.adminNotes !== undefined
          ? { adminNotes: data.adminNotes?.trim() || null }
          : {}),
      },
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: data.status ? `APPOINTMENT_STATUS_${data.status}` : "APPOINTMENT_UPDATED",
      entityType: "Appointment",
      entityId: existing.id,
      ipAddress,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Errore aggiornamento appuntamento:", err);
    return NextResponse.json(
      { error: "Errore interno durante l'aggiornamento dell'appuntamento." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const appointmentId = req.nextUrl.searchParams.get("id");
    if (!appointmentId) {
      return NextResponse.json({ error: "ID mancante" }, { status: 400 });
    }

    const existing = await prisma.appointment.findFirst({
      where: { id: appointmentId, clinicId: session.clinicId },
      include: { invoice: { select: { id: true } } },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Appuntamento non trovato." },
        { status: 404 }
      );
    }

    if (existing.invoice) {
      return NextResponse.json(
        {
          error:
            "Impossibile eliminare un appuntamento già fatturato. Imposta lo stato su Annullato se necessario.",
        },
        { status: 400 }
      );
    }

    await prisma.appointment.delete({ where: { id: existing.id } });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "APPOINTMENT_DELETED",
      entityType: "Appointment",
      entityId: existing.id,
      ipAddress,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Errore eliminazione appuntamento:", err);
    return NextResponse.json(
      { error: "Errore interno durante l'eliminazione dell'appuntamento." },
      { status: 500 }
    );
  }
}
