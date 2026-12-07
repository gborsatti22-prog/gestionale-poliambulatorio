import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { decryptText, encryptText } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";

const createClinicalRecordSchema = z.object({
  patientUuid: z.string().uuid("ID paziente non valido"),
  title: z.string().min(2, "Inserisci il titolo o motivo della visita"),
  anamnesi: z.string().optional(),
  esameObiettivo: z.string().optional(),
  diagnosi: z.string().min(2, "Inserisci la valutazione o diagnosi clinica"),
  terapia: z.string().optional(),
});

function canAccessClinicalData(role: string) {
  return role === "DOCTOR" || role === "CLINIC_ADMIN";
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const patientUuid = req.nextUrl.searchParams.get("patientUuid");
    if (!patientUuid) {
      return NextResponse.json({ error: "patientUuid mancante" }, { status: 400 });
    }

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    if (!canAccessClinicalData(session.role)) {
      await writeAuditLog({
        clinicId: session.clinicId,
        userId: session.userId,
        userRole: session.role,
        action: "UNAUTHORIZED_CLINICAL_RECORD_READ_BLOCKED",
        entityType: "ClinicalRecord",
        entityId: patientUuid,
        ipAddress,
      });
      return NextResponse.json(
        {
          error:
            "Accesso negato (Art. 9 GDPR): il profilo Segreteria non è autorizzato a consultare le cartelle cliniche.",
        },
        { status: 403 }
      );
    }

    const patient = await prisma.patientIdentity.findFirst({
      where: { id: patientUuid, clinicId: session.clinicId },
      select: { id: true },
    });

    if (!patient) {
      return NextResponse.json({ error: "Paziente non trovato" }, { status: 404 });
    }

    const records = await prisma.clinicalRecord.findMany({
      where: {
        clinicId: session.clinicId,
        patientUuid: patient.id,
      },
      orderBy: { createdAt: "desc" },
      include: {
        author: {
          select: {
            firstName: true,
            lastName: true,
            role: true,
          },
        },
      },
    });

    const decryptedRecords = records.map((rec) => {
      try {
        const parsed = JSON.parse(decryptText(rec.encryptedData));
        return {
          id: rec.id,
          createdAt: rec.createdAt.toISOString(),
          authorName: `${rec.author.firstName} ${rec.author.lastName}`,
          title: parsed.title || "Referto Clinico",
          anamnesi: parsed.anamnesi || "",
          esameObiettivo: parsed.esameObiettivo || "",
          diagnosi: parsed.diagnosi || "",
          terapia: parsed.terapia || "",
        };
      } catch {
        return {
          id: rec.id,
          createdAt: rec.createdAt.toISOString(),
          authorName: `${rec.author.firstName} ${rec.author.lastName}`,
          title: "Errore decifratura referto",
          anamnesi: "",
          esameObiettivo: "",
          diagnosi: "Impossibile decifrare il payload con la chiave corrente.",
          terapia: "",
        };
      }
    });

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "CLINICAL_RECORDS_DECRYPTED_AND_VIEWED",
      entityType: "PatientIdentity",
      entityId: patient.id,
      ipAddress,
    });

    return NextResponse.json({ records: decryptedRecords });
  } catch (err) {
    console.error("Errore lettura cartella clinica:", err);
    return NextResponse.json(
      { error: "Errore interno durante la decifratura della cartella clinica." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    if (!canAccessClinicalData(session.role)) {
      await writeAuditLog({
        clinicId: session.clinicId,
        userId: session.userId,
        userRole: session.role,
        action: "UNAUTHORIZED_CLINICAL_RECORD_WRITE_BLOCKED",
        entityType: "ClinicalRecord",
        ipAddress,
      });
      return NextResponse.json(
        {
          error:
            "Accesso negato (Art. 9 GDPR): solo il personale sanitario può inserire referti clinici.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = createClinicalRecordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati referto non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const patient = await prisma.patientIdentity.findFirst({
      where: { id: data.patientUuid, clinicId: session.clinicId },
      include: {
        consents: {
          where: { consentType: "PRIVACY_HEALTH_DATA" },
          orderBy: { grantedAt: "desc" },
          take: 1,
        },
      },
    });

    if (!patient) {
      return NextResponse.json({ error: "Paziente non trovato" }, { status: 404 });
    }

    const hasHealthConsent = patient.consents[0]?.granted === true;
    if (!hasHealthConsent) {
      return NextResponse.json(
        {
          error:
            "Consenso GDPR Art. 9 revocato o mancante: impossibile registrare dati sanitari finché il paziente non rinnova il consenso.",
        },
        { status: 403 }
      );
    }

    const plainPayload = JSON.stringify({
      title: data.title.trim(),
      anamnesi: data.anamnesi?.trim() || "",
      esameObiettivo: data.esameObiettivo?.trim() || "",
      diagnosi: data.diagnosi.trim(),
      terapia: data.terapia?.trim() || "",
    });

    const encryptedData = encryptText(plainPayload);

    const record = await prisma.clinicalRecord.create({
      data: {
        clinicId: session.clinicId,
        patientUuid: patient.id,
        authorId: session.userId,
        encryptedData,
      },
    });

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "CLINICAL_RECORD_ENCRYPTED_AND_CREATED",
      entityType: "ClinicalRecord",
      entityId: record.id,
      ipAddress,
    });

    return NextResponse.json({ recordId: record.id });
  } catch (err) {
    console.error("Errore salvataggio referto:", err);
    return NextResponse.json(
      { error: "Errore interno durante la cifratura e il salvataggio del referto." },
      { status: 500 }
    );
  }
}
