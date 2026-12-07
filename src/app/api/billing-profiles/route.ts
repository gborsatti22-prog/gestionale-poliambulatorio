import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";
import { encryptStsSecret } from "@/lib/sts-connector";

const billingProfileSchema = z.object({
  type: z.enum(["CLINIC", "DOCTOR"]),
  doctorUserId: z.string().uuid().optional().nullable(),
  businessName: z.string().min(2, "Inserisci la ragione sociale o intestazione"),
  vatNumber: z
    .string()
    .trim()
    .min(11, "La Partita IVA deve contenere 11 cifre")
    .max(16, "Partita IVA non valida"),
  fiscalCode: z
    .string()
    .trim()
    .min(11, "Codice Fiscale non valido")
    .max(16, "Codice Fiscale non valido"),
  address: z.string().min(3, "Inserisci l'indirizzo fiscale"),
  city: z.string().min(2, "Inserisci il comune"),
  zipCode: z.string().min(5, "Inserisci il CAP").max(10),
  iban: z.string().optional().nullable(),
  invoicePrefix: z.string().min(1).max(10).default("FATT"),
  nextInvoiceNumber: z.number().int().min(1).default(1),
  stsEnvironment: z.enum(["SIMULATION", "TEST", "PRODUCTION"]).default("SIMULATION"),
  stsUsername: z.string().optional().nullable(),
  stsPassword: z.string().optional().nullable(),
  stsPincode: z.string().optional().nullable(),
  stsCodiceRegione: z.string().max(3).optional().nullable(),
  stsCodiceAsl: z.string().max(3).optional().nullable(),
  stsCodiceSsa: z.string().max(10).optional().nullable(),
  stsCertificatePem: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = billingProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati fiscali non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    if (data.type === "CLINIC" && session.role !== "CLINIC_ADMIN") {
      return NextResponse.json(
        { error: "Solo l'amministratore può configurare i dati fiscali del poliambulatorio." },
        { status: 403 }
      );
    }

    if (data.type === "DOCTOR") {
      if (!data.doctorUserId) {
        return NextResponse.json(
          { error: "Seleziona il medico titolare del profilo fiscale." },
          { status: 400 }
        );
      }
      if (session.role === "DOCTOR" && data.doctorUserId !== session.userId) {
        return NextResponse.json(
          { error: "Puoi configurare esclusivamente il tuo profilo fiscale personale." },
          { status: 403 }
        );
      }
      const doctor = await prisma.user.findFirst({
        where: { id: data.doctorUserId, clinicId: session.clinicId },
      });
      if (!doctor) {
        return NextResponse.json({ error: "Medico non trovato" }, { status: 404 });
      }
    }

    const stsUpdateFields: Record<string, unknown> = {
      stsEnvironment: data.stsEnvironment,
      stsCodiceRegione: data.stsCodiceRegione?.trim().toUpperCase() || null,
      stsCodiceAsl: data.stsCodiceAsl?.trim().toUpperCase() || null,
      stsCodiceSsa: data.stsCodiceSsa?.trim().toUpperCase() || null,
    };

    if (data.stsUsername && data.stsUsername.trim().length > 0) {
      stsUpdateFields.stsUsernameEnc = encryptStsSecret(data.stsUsername.trim());
    }
    if (data.stsPassword && data.stsPassword.trim().length > 0) {
      stsUpdateFields.stsPasswordEnc = encryptStsSecret(data.stsPassword.trim());
    }
    if (data.stsPincode && data.stsPincode.trim().length > 0) {
      stsUpdateFields.stsPincodeEnc = encryptStsSecret(data.stsPincode.trim());
    }
    if (data.stsCertificatePem && data.stsCertificatePem.trim().length > 0) {
      stsUpdateFields.stsCertificatePem = data.stsCertificatePem.trim();
    }

    const baseData = {
      businessName: data.businessName.trim(),
      vatNumber: data.vatNumber.trim().toUpperCase(),
      fiscalCode: data.fiscalCode.trim().toUpperCase(),
      address: data.address.trim(),
      city: data.city.trim(),
      zipCode: data.zipCode.trim(),
      iban: data.iban?.trim().toUpperCase() || null,
      invoicePrefix: data.invoicePrefix.trim().toUpperCase(),
      nextInvoiceNumber: data.nextInvoiceNumber,
      ...stsUpdateFields,
    };

    let profileId: string;

    if (data.type === "CLINIC") {
      const existingClinicProfile = await prisma.billingProfile.findFirst({
        where: { clinicId: session.clinicId, type: "CLINIC" },
      });

      if (existingClinicProfile) {
        const updated = await prisma.billingProfile.update({
          where: { id: existingClinicProfile.id },
          data: baseData,
        });
        profileId = updated.id;
      } else {
        const created = await prisma.billingProfile.create({
          data: {
            clinicId: session.clinicId,
            type: "CLINIC",
            doctorUserId: null,
            ...baseData,
          },
        });
        profileId = created.id;
      }
    } else {
      const upserted = await prisma.billingProfile.upsert({
        where: { doctorUserId: data.doctorUserId! },
        update: baseData,
        create: {
          clinicId: session.clinicId,
          type: "DOCTOR",
          doctorUserId: data.doctorUserId!,
          ...baseData,
        },
      });
      profileId = upserted.id;
    }

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: `BILLING_PROFILE_SAVED_${data.type}_${data.stsEnvironment}`,
      entityType: "BillingProfile",
      entityId: profileId,
      ipAddress,
    });

    return NextResponse.json({ profileId });
  } catch (err) {
    console.error("Errore salvataggio profilo fiscale:", err);
    return NextResponse.json(
      { error: "Errore interno durante il salvataggio del profilo fiscale." },
      { status: 500 }
    );
  }
}
