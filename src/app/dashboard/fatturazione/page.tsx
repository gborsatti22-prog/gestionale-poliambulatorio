import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import FatturazioneManager, {
  BillingProfileItem,
  InvoiceItem,
  UnbilledAppointmentOption,
} from "@/components/FatturazioneManager";

export const instant = false;

export default async function FatturazionePage() {
  const session = await getSession();
  if (!session || !session.twoFactorVerified) {
    redirect("/");
  }

  const [clinic, profiles, invoices, doctors, patients, appointments] =
    await Promise.all([
      prisma.clinic.findUniqueOrThrow({
        where: { id: session.clinicId },
        select: { name: true },
      }),
      prisma.billingProfile.findMany({
        where: { clinicId: session.clinicId },
        orderBy: [{ type: "asc" }, { businessName: "asc" }],
        include: {
          doctorUser: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.invoice.findMany({
        where: { clinicId: session.clinicId },
        orderBy: { issueDate: "desc" },
        include: {
          billingProfile: true,
          patient: {
            select: {
              firstName: true,
              lastName: true,
              fiscalCode: true,
              address: true,
            },
          },
        },
      }),
      prisma.user.findMany({
        where: {
          clinicId: session.clinicId,
          isActive: true,
          role: { in: ["DOCTOR", "CLINIC_ADMIN"] },
        },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        select: { id: true, firstName: true, lastName: true },
      }),
      prisma.patientIdentity.findMany({
        where: { clinicId: session.clinicId },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        include: {
          consents: {
            where: { consentType: "STS_TRANSMISSION" },
            orderBy: { grantedAt: "desc" },
            take: 1,
          },
        },
      }),
      prisma.appointment.findMany({
        where: {
          clinicId: session.clinicId,
          status: { notIn: ["CANCELLED", "NO_SHOW"] },
          invoice: { is: null },
        },
        orderBy: { startTime: "desc" },
        take: 60,
        include: {
          patient: { select: { id: true, firstName: true, lastName: true } },
          professional: { select: { id: true, firstName: true, lastName: true } },
          department: { select: { name: true } },
          serviceRate: {
            select: {
              serviceName: true,
              hourlyRateCents: true,
              isVatExempt: true,
            },
          },
        },
      }),
    ]);

  const serializedProfiles: BillingProfileItem[] = profiles.map((p) => ({
    id: p.id,
    type: p.type,
    doctorUserId: p.doctorUserId,
    doctorName: p.doctorUser
      ? `${p.doctorUser.firstName} ${p.doctorUser.lastName}`
      : null,
    businessName: p.businessName,
    vatNumber: p.vatNumber,
    fiscalCode: p.fiscalCode,
    address: p.address,
    city: p.city,
    zipCode: p.zipCode,
    iban: p.iban,
    invoicePrefix: p.invoicePrefix,
    nextInvoiceNumber: p.nextInvoiceNumber,
    stsEnvironment: p.stsEnvironment === "PRODUCTION" ? "PRODUCTION" : p.stsEnvironment === "SIMULATION" ? "SIMULATION" : "TEST",
    stsConfigured: p.stsEnvironment === "SIMULATION" || Boolean(
      p.stsUsernameEnc &&
        p.stsPasswordEnc &&
        p.stsPincodeEnc &&
        p.stsCertificatePem
    ),
    stsCodiceRegione: p.stsCodiceRegione,
    stsCodiceAsl: p.stsCodiceAsl,
    stsCodiceSsa: p.stsCodiceSsa,
  }));

  const serializedInvoices: InvoiceItem[] = invoices.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    issueDate: inv.issueDate.toISOString(),
    description: inv.description,
    subtotalCents: inv.subtotalCents,
    vatAmountCents: inv.vatAmountCents,
    stampDutyCents: inv.stampDutyCents,
    totalCents: inv.totalCents,
    vatExemptionClause: inv.vatExemptionClause,
    paymentMethod: inv.paymentMethod,
    stsPatientOpposed: inv.stsPatientOpposed,
    isPrivatePatient: inv.isPrivatePatient,
    stsStatus: inv.stsStatus,
    stsProtocolNumber: inv.stsProtocolNumber,
    stsSentAt: inv.stsSentAt ? inv.stsSentAt.toISOString() : null,
    stsErrorMessage: inv.stsErrorMessage,
    issuerType: inv.billingProfile.type,
    issuerBusinessName: inv.billingProfile.businessName,
    issuerVatNumber: inv.billingProfile.vatNumber,
    issuerFiscalCode: inv.billingProfile.fiscalCode,
    issuerFullAddress: `${inv.billingProfile.address}, ${inv.billingProfile.zipCode} ${inv.billingProfile.city}`,
    issuerIban: inv.billingProfile.iban,
    patientName: `${inv.patient.firstName} ${inv.patient.lastName}`,
    patientFiscalCode: inv.patient.fiscalCode,
    patientAddress: inv.patient.address,
  }));

  const serializedPatients = patients.map((p) => ({
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    fiscalCode: p.fiscalCode,
    address: p.address,
    stsAllowed: p.consents[0] ? p.consents[0].granted : true,
  }));

  const serializedAppointments: UnbilledAppointmentOption[] = appointments.map(
    (a) => {
      const durationMinutes = Math.max(
        1,
        (a.endTime.getTime() - a.startTime.getTime()) / 60000
      );
      const estimatedEuro = a.serviceRate
        ? Number(
            (
              ((a.serviceRate.hourlyRateCents * durationMinutes) / 60) /
              100
            ).toFixed(2)
          )
        : null;

      return {
        id: a.id,
        startTime: a.startTime.toISOString(),
        endTime: a.endTime.toISOString(),
        patientId: a.patient.id,
        patientName: `${a.patient.lastName} ${a.patient.firstName}`,
        professionalId: a.professional.id,
        professionalName: `${a.professional.firstName} ${a.professional.lastName}`,
        departmentName: a.department.name,
        serviceName: a.serviceRate?.serviceName ?? null,
        estimatedEuro,
        isVatExempt: a.serviceRate?.isVatExempt ?? true,
      };
    }
  );

  return (
    <FatturazioneManager
      billingProfiles={serializedProfiles}
      invoices={serializedInvoices}
      doctors={doctors}
      patients={serializedPatients}
      unbilledAppointments={serializedAppointments}
      currentUserRole={session.role}
      clinicName={clinic.name}
    />
  );
}
