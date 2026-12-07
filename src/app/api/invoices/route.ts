import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

const createInvoiceSchema = z.object({
  billingProfileId: z.string().uuid("Seleziona il soggetto emittente"),
  patientId: z.string().uuid("Seleziona il paziente"),
  appointmentId: z.string().uuid().optional().nullable(),
  description: z.string().min(3, "Inserisci la descrizione della prestazione"),
  subtotalEuro: z.number().positive("L'imponibile deve essere maggiore di zero"),
  isVatExempt: z.boolean().default(true),
  applyStampDuty: z.boolean().default(false),
  paymentMethod: z.string().min(2, "Seleziona la modalità di pagamento"),
  stsPatientOpposed: z.boolean().default(false),
  isPrivatePatient: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati fattura non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const [profile, patient] = await Promise.all([
      prisma.billingProfile.findFirst({
        where: { id: data.billingProfileId, clinicId: session.clinicId },
      }),
      prisma.patientIdentity.findFirst({
        where: { id: data.patientId, clinicId: session.clinicId },
      }),
    ]);

    if (!profile || !patient) {
      return NextResponse.json(
        { error: "Profilo emittente o paziente non validi." },
        { status: 404 }
      );
    }

    if (data.appointmentId) {
      const existingInv = await prisma.invoice.findUnique({
        where: { appointmentId: data.appointmentId },
      });
      if (existingInv) {
        return NextResponse.json(
          { error: "Questo appuntamento risulta già fatturato." },
          { status: 409 }
        );
      }
    }

    const subtotalCents = Math.round(data.subtotalEuro * 100);
    const vatAmountCents = data.isVatExempt ? 0 : Math.round(subtotalCents * 0.22);
    // Imposta di bollo € 2,00 dovuta su prestazioni esenti IVA > € 77,47
    const stampDutyCents =
      data.isVatExempt && data.applyStampDuty && subtotalCents > 7747 ? 200 : 0;
    const totalCents = subtotalCents + vatAmountCents + stampDutyCents;

    const vatExemptionClause = data.isVatExempt
      ? "Operazione esente IVA ai sensi dell'art. 10, comma 1, n. 18 del DPR 633/1972"
      : null;

    const issueDate = new Date();
    const year = issueDate.getFullYear();

    const invoice = await prisma.$transaction(async (tx) => {
      const freshProfile = await tx.billingProfile.findUniqueOrThrow({
        where: { id: profile.id },
      });

      const seqStr = String(freshProfile.nextInvoiceNumber).padStart(4, "0");
      const invoiceNumber = `${freshProfile.invoicePrefix}-${year}-${seqStr}`;

      await tx.billingProfile.update({
        where: { id: freshProfile.id },
        data: { nextInvoiceNumber: freshProfile.nextInvoiceNumber + 1 },
      });

      const created = await tx.invoice.create({
        data: {
          clinicId: session.clinicId,
          billingProfileId: freshProfile.id,
          appointmentId: data.appointmentId || null,
          patientId: patient.id,
          invoiceNumber,
          issueDate,
          description: data.description.trim(),
          subtotalCents,
          vatAmountCents,
          stampDutyCents,
          totalCents,
          vatExemptionClause,
          paymentMethod: data.paymentMethod,
          stsPatientOpposed: data.stsPatientOpposed,
          isPrivatePatient: data.isPrivatePatient,
        },
      });

      if (data.appointmentId) {
        await tx.appointment.updateMany({
          where: {
            id: data.appointmentId,
            clinicId: session.clinicId,
            status: { in: ["SCHEDULED", "IN_PROGRESS"] },
          },
          data: { status: "COMPLETED" },
        });
      }

      return created;
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: `INVOICE_ISSUED_${profile.type}`,
      entityType: "Invoice",
      entityId: invoice.id,
      ipAddress,
    });

    return NextResponse.json({ invoiceId: invoice.id });
  } catch (err) {
    console.error("Errore emissione fattura:", err);
    return NextResponse.json(
      { error: "Errore interno durante l'emissione della fattura sanitaria." },
      { status: 500 }
    );
  }
}
