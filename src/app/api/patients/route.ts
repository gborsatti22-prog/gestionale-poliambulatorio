import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { hashFiscalCode } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";

const createPatientSchema = z.object({
  firstName: z.string().min(2, "Inserisci il nome del paziente"),
  lastName: z.string().min(2, "Inserisci il cognome del paziente"),
  fiscalCode: z
    .string()
    .trim()
    .min(11, "Codice Fiscale non valido (16 caratteri per persone fisiche)")
    .max(16, "Codice Fiscale troppo lungo"),
  birthDate: z.string().optional(),
  email: z.string().email("Email non valida").optional().or(z.literal("")),
  phone: z.string().optional(),
  address: z.string().optional(),
  privacyHealthConsent: z.literal(true, {
    errorMap: () => ({
      message: "Il consenso al trattamento dei dati sanitari (Art. 9 GDPR) è obbligatorio.",
    }),
  }),
  stsTransmissionAllowed: z.boolean().default(true),
});

const updatePatientSchema = z.object({
  patientId: z.string().uuid("ID paziente non valido"),
  firstName: z.string().min(2, "Inserisci il nome").optional(),
  lastName: z.string().min(2, "Inserisci il cognome").optional(),
  email: z.string().email("Email non valida").optional().or(z.literal("")),
  phone: z.string().optional(),
  address: z.string().optional(),
  toggleConsentType: z.enum(["PRIVACY_HEALTH_DATA", "STS_TRANSMISSION"]).optional(),
  toggleConsentGranted: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createPatientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati paziente non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedCf = data.fiscalCode.trim().toUpperCase();
    const cfHash = hashFiscalCode(normalizedCf);

    const existing = await prisma.patientIdentity.findUnique({
      where: {
        clinicId_fiscalCodeHash: {
          clinicId: session.clinicId,
          fiscalCodeHash: cfHash,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Esiste già un paziente registrato con questo Codice Fiscale." },
        { status: 409 }
      );
    }

    const parsedBirthDate =
      data.birthDate && data.birthDate.trim().length > 0
        ? new Date(`${data.birthDate.trim()}T00:00:00.000Z`)
        : null;

    const patient = await prisma.$transaction(async (tx) => {
      const created = await tx.patientIdentity.create({
        data: {
          clinicId: session.clinicId,
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          fiscalCode: normalizedCf,
          fiscalCodeHash: cfHash,
          birthDate: parsedBirthDate && !isNaN(parsedBirthDate.getTime()) ? parsedBirthDate : null,
          email: data.email?.trim() || null,
          phone: data.phone?.trim() || null,
          address: data.address?.trim() || null,
        },
      });

      await tx.patientConsent.createMany({
        data: [
          {
            patientId: created.id,
            consentType: "PRIVACY_HEALTH_DATA",
            granted: true,
            documentVersion: "GDPR-ART9-2026.1",
          },
          {
            patientId: created.id,
            consentType: "STS_TRANSMISSION",
            granted: data.stsTransmissionAllowed,
            documentVersion: "STS-MEF-2026.1",
          },
        ],
      });

      return created;
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "PATIENT_CREATED",
      entityType: "PatientIdentity",
      entityId: patient.id,
      ipAddress,
    });

    return NextResponse.json({ patientId: patient.id });
  } catch (err) {
    console.error("Errore creazione paziente:", err);
    return NextResponse.json(
      { error: "Errore interno durante la registrazione del paziente." },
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
    const parsed = updatePatientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati aggiornamento non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const patient = await prisma.patientIdentity.findFirst({
      where: { id: data.patientId, clinicId: session.clinicId },
    });

    if (!patient) {
      return NextResponse.json({ error: "Paziente non trovato" }, { status: 404 });
    }

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    if (
      data.toggleConsentType &&
      typeof data.toggleConsentGranted === "boolean"
    ) {
      const existingConsent = await prisma.patientConsent.findFirst({
        where: {
          patientId: patient.id,
          consentType: data.toggleConsentType,
        },
        orderBy: { grantedAt: "desc" },
      });

      if (existingConsent) {
        await prisma.patientConsent.update({
          where: { id: existingConsent.id },
          data: {
            granted: data.toggleConsentGranted,
            grantedAt: data.toggleConsentGranted ? new Date() : existingConsent.grantedAt,
            revokedAt: data.toggleConsentGranted ? null : new Date(),
          },
        });
      } else {
        await prisma.patientConsent.create({
          data: {
            patientId: patient.id,
            consentType: data.toggleConsentType,
            granted: data.toggleConsentGranted,
            revokedAt: data.toggleConsentGranted ? null : new Date(),
            documentVersion: "GDPR-2026.1",
          },
        });
      }

      await writeAuditLog({
        clinicId: session.clinicId,
        userId: session.userId,
        userRole: session.role,
        action: `PATIENT_CONSENT_${data.toggleConsentType}_${
          data.toggleConsentGranted ? "GRANTED" : "REVOKED"
        }`,
        entityType: "PatientIdentity",
        entityId: patient.id,
        ipAddress,
      });

      return NextResponse.json({ success: true });
    }

    await prisma.patientIdentity.update({
      where: { id: patient.id },
      data: {
        ...(data.firstName ? { firstName: data.firstName.trim() } : {}),
        ...(data.lastName ? { lastName: data.lastName.trim() } : {}),
        ...(typeof data.email === "string" ? { email: data.email.trim() || null } : {}),
        ...(typeof data.phone === "string" ? { phone: data.phone.trim() || null } : {}),
        ...(typeof data.address === "string" ? { address: data.address.trim() || null } : {}),
      },
    });

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "PATIENT_IDENTITY_UPDATED",
      entityType: "PatientIdentity",
      entityId: patient.id,
      ipAddress,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Errore aggiornamento paziente:", err);
    return NextResponse.json(
      { error: "Errore interno durante l'aggiornamento del paziente." },
      { status: 500 }
    );
  }
}
