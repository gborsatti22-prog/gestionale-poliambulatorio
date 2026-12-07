import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import DashboardOverview, {
  RecentInvoiceItem,
  TodayAppointmentItem,
} from "@/components/DashboardOverview";

export const instant = false;

export default async function DashboardPage() {
  const session = await getSession();
  if (!session || !session.twoFactorVerified) {
    redirect("/");
  }

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );

  const [
    clinic,
    currentUser,
    clinicBillingProfile,
    todayAppointmentsRaw,
    totalPatientsCount,
    pendingStsInvoicesCount,
    totalAuditLogsCount,
    recentInvoicesRaw,
  ] = await Promise.all([
    prisma.clinic.findUniqueOrThrow({
      where: { id: session.clinicId },
      select: { name: true },
    }),
    prisma.user.findUniqueOrThrow({
      where: { id: session.userId },
      select: { firstName: true, lastName: true, role: true },
    }),
    prisma.billingProfile.findFirst({
      where: { clinicId: session.clinicId, type: "CLINIC" },
      select: {
        businessName: true,
        vatNumber: true,
        address: true,
        zipCode: true,
        city: true,
      },
    }),
    prisma.appointment.findMany({
      where: {
        clinicId: session.clinicId,
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
        startTime: { gte: startOfToday, lte: endOfToday },
      },
      orderBy: { startTime: "asc" },
      include: {
        department: { select: { name: true, color: true } },
        professional: { select: { firstName: true, lastName: true } },
        patient: { select: { firstName: true, lastName: true } },
        machine: { select: { name: true } },
      },
    }),
    prisma.patientIdentity.count({
      where: { clinicId: session.clinicId },
    }),
    prisma.invoice.count({
      where: {
        clinicId: session.clinicId,
        isPrivatePatient: true,
        stsStatus: { in: ["PENDING", "ERROR"] },
      },
    }),
    prisma.auditLog.count({
      where: { clinicId: session.clinicId },
    }),
    prisma.invoice.findMany({
      where: { clinicId: session.clinicId },
      orderBy: { issueDate: "desc" },
      take: 5,
      include: {
        billingProfile: { select: { businessName: true, type: true } },
        patient: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  const todayAppointments: TodayAppointmentItem[] = todayAppointmentsRaw.map(
    (a) => ({
      id: a.id,
      startTime: a.startTime.toISOString(),
      endTime: a.endTime.toISOString(),
      status: a.status,
      departmentName: a.department.name,
      departmentColor: a.department.color,
      professionalName: `${a.professional.firstName} ${a.professional.lastName}`,
      patientName: `${a.patient.lastName} ${a.patient.firstName}`,
      machineName: a.machine?.name ?? null,
    })
  );

  const recentInvoices: RecentInvoiceItem[] = recentInvoicesRaw.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    issueDate: inv.issueDate.toISOString(),
    totalCents: inv.totalCents,
    issuerName: inv.billingProfile.businessName,
    issuerType: inv.billingProfile.type,
    patientName: `${inv.patient.firstName} ${inv.patient.lastName}`,
    stsStatus: inv.stsStatus,
    stsProtocolNumber: inv.stsProtocolNumber,
    stsPatientOpposed: inv.stsPatientOpposed,
  }));

  return (
    <DashboardOverview
      clinicName={clinic.name}
      clinicFiscalInfo={
        clinicBillingProfile
          ? {
              businessName: clinicBillingProfile.businessName,
              vatNumber: clinicBillingProfile.vatNumber,
              fullAddress: `${clinicBillingProfile.address}, ${clinicBillingProfile.zipCode} ${clinicBillingProfile.city}`,
            }
          : null
      }
      userName={`${currentUser.firstName} ${currentUser.lastName}`}
      userRole={currentUser.role}
      todayAppointments={todayAppointments}
      totalPatientsCount={totalPatientsCount}
      pendingStsInvoicesCount={pendingStsInvoicesCount}
      totalAuditLogsCount={totalAuditLogsCount}
      recentInvoices={recentInvoices}
    />
  );
}
