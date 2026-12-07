import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import PazientiManager, { PatientItem } from "@/components/PazientiManager";

export const instant = false;

export default async function PazientiPage() {
  const session = await getSession();
  if (!session || !session.twoFactorVerified) {
    redirect("/");
  }

  const rawPatients = await prisma.patientIdentity.findMany({
    where: { clinicId: session.clinicId },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    include: {
      consents: {
        orderBy: { grantedAt: "desc" },
      },
      appointments: {
        orderBy: { startTime: "desc" },
        include: {
          department: { select: { name: true, color: true } },
          professional: { select: { firstName: true, lastName: true } },
          serviceRate: { select: { serviceName: true } },
        },
      },
      invoices: {
        orderBy: { issueDate: "desc" },
        include: {
          billingProfile: { select: { businessName: true } },
        },
      },
    },
  });

  const serializedPatients: PatientItem[] = rawPatients.map((p) => ({
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    fiscalCode: p.fiscalCode,
    birthDate: p.birthDate ? p.birthDate.toISOString() : null,
    email: p.email,
    phone: p.phone,
    address: p.address,
    createdAt: p.createdAt.toISOString(),
    consents: p.consents.map((c) => ({
      id: c.id,
      consentType: c.consentType,
      granted: c.granted,
      grantedAt: c.grantedAt.toISOString(),
      revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
    })),
    appointments: p.appointments.map((a) => ({
      id: a.id,
      startTime: a.startTime.toISOString(),
      status: a.status,
      departmentName: a.department.name,
      departmentColor: a.department.color,
      professionalName: `${a.professional.firstName} ${a.professional.lastName}`,
      serviceName: a.serviceRate?.serviceName ?? null,
    })),
    invoices: p.invoices.map((i) => ({
      id: i.id,
      invoiceNumber: i.invoiceNumber,
      issueDate: i.issueDate.toISOString(),
      description: i.description,
      totalCents: i.totalCents,
      issuerName: i.billingProfile.businessName,
      stsPatientOpposed: i.stsPatientOpposed,
    })),
  }));

  return (
    <PazientiManager
      patients={serializedPatients}
      currentUserRole={session.role}
    />
  );
}
