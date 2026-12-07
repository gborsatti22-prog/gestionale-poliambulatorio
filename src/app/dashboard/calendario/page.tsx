import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import CalendarioManager, {
  CalendarAppointment,
} from "@/components/CalendarioManager";

export const instant = false;

export default async function CalendarioPage() {
  const session = await getSession();
  if (!session || !session.twoFactorVerified) {
    redirect("/");
  }

  const [appointments, departments, staff, machines, patients] =
    await Promise.all([
      prisma.appointment.findMany({
        where: { clinicId: session.clinicId },
        orderBy: { startTime: "asc" },
        include: {
          department: { select: { id: true, name: true, color: true } },
          professional: { select: { id: true, firstName: true, lastName: true } },
          patient: {
            select: { id: true, firstName: true, lastName: true, fiscalCode: true },
          },
          serviceRate: {
            select: { id: true, serviceName: true, hourlyRateCents: true },
          },
          machine: { select: { id: true, name: true } },
        },
      }),
      prisma.department.findMany({
        where: { clinicId: session.clinicId },
        orderBy: { name: "asc" },
        select: { id: true, name: true, color: true },
      }),
      prisma.user.findMany({
        where: {
          clinicId: session.clinicId,
          isActive: true,
          role: { in: ["DOCTOR", "CLINIC_ADMIN"] },
        },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        select: {
          id: true,
          firstName: true,
          lastName: true,
          role: true,
          departments: { select: { departmentId: true } },
          serviceRates: {
            orderBy: { serviceName: "asc" },
            select: {
              id: true,
              serviceName: true,
              hourlyRateCents: true,
              defaultMinutes: true,
              isVatExempt: true,
            },
          },
        },
      }),
      prisma.machine.findMany({
        where: { clinicId: session.clinicId, isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          serialNumber: true,
          departments: { select: { departmentId: true } },
        },
      }),
      prisma.patientIdentity.findMany({
        where: { clinicId: session.clinicId },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        select: {
          id: true,
          firstName: true,
          lastName: true,
          fiscalCode: true,
        },
      }),
    ]);

  const serializedAppointments: CalendarAppointment[] = appointments.map((a) => ({
    id: a.id,
    departmentId: a.departmentId,
    departmentName: a.department.name,
    departmentColor: a.department.color,
    professionalId: a.professionalId,
    professionalName: `${a.professional.firstName} ${a.professional.lastName}`,
    patientId: a.patientId,
    patientName: `${a.patient.lastName} ${a.patient.firstName}`,
    patientFiscalCode: a.patient.fiscalCode,
    serviceRateId: a.serviceRateId,
    serviceName: a.serviceRate?.serviceName ?? null,
    hourlyRateCents: a.serviceRate?.hourlyRateCents ?? null,
    machineId: a.machineId,
    machineName: a.machine?.name ?? null,
    startTime: a.startTime.toISOString(),
    endTime: a.endTime.toISOString(),
    status: a.status,
    adminNotes: a.adminNotes,
  }));

  const serializedProfessionals = staff.map((s) => ({
    id: s.id,
    firstName: s.firstName,
    lastName: s.lastName,
    role: s.role,
    departmentIds: s.departments.map((d) => d.departmentId),
    serviceRates: s.serviceRates,
  }));

  const serializedMachines = machines.map((m) => ({
    id: m.id,
    name: m.name,
    serialNumber: m.serialNumber,
    departmentIds: m.departments.map((d) => d.departmentId),
  }));

  return (
    <CalendarioManager
      appointments={serializedAppointments}
      departments={departments}
      professionals={serializedProfessionals}
      machines={serializedMachines}
      patients={patients}
      currentUserId={session.userId}
    />
  );
}
