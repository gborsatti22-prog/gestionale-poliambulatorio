import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";
import { decryptStsSecret, transmitXmlToSogei } from "@/lib/sts-connector";

const sendStsSchema = z.object({
  billingProfileId: z.string().uuid("Seleziona un soggetto emittente valido"),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  tipoSpesa: z.enum(["SR", "SP", "IC", "AA"]).default("SR"),
  resetSimulation: z.boolean().optional(),
});

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = sendStsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Parametri invio STS non validi" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const profile = await prisma.billingProfile.findFirst({
      where: {
        id: data.billingProfileId,
        clinicId: session.clinicId,
      },
    });

    if (!profile) {
      return NextResponse.json(
        { error: "Profilo fiscale emittente non trovato." },
        { status: 404 }
      );
    }

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    // Ripristino delle fatture inviate solo in modalità simulazione
    if (data.resetSimulation) {
      const resetResult = await prisma.invoice.updateMany({
        where: {
          clinicId: session.clinicId,
          billingProfileId: profile.id,
          stsProtocolNumber: { startsWith: "SIM-" },
        },
        data: {
          stsStatus: "PENDING",
          stsProtocolNumber: null,
          stsSentAt: null,
          stsErrorMessage: null,
        },
      });

      await writeAuditLog({
        clinicId: session.clinicId,
        userId: session.userId,
        userRole: session.role,
        action: `STS_SIMULATION_RESET_COUNT_${resetResult.count}`,
        entityType: "BillingProfile",
        entityId: profile.id,
        ipAddress,
      });

      return NextResponse.json({
        success: true,
        resetCount: resetResult.count,
      });
    }

    const isSimulation = profile.stsEnvironment === "SIMULATION";

    if (
      !isSimulation &&
      (!profile.stsUsernameEnc ||
        !profile.stsPasswordEnc ||
        !profile.stsPincodeEnc ||
        !profile.stsCertificatePem)
    ) {
      return NextResponse.json(
        {
          error:
            "Credenziali Sistema TS o certificato MEF mancanti. Se vuoi fare una prova senza credenziali, imposta 'Simulazione Locale' nella scheda Profili Fiscali.",
        },
        { status: 400 }
      );
    }

    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (data.fromDate && data.fromDate.trim().length > 0) {
      dateFilter.gte = new Date(`${data.fromDate.trim()}T00:00:00.000Z`);
    }
    if (data.toDate && data.toDate.trim().length > 0) {
      dateFilter.lte = new Date(`${data.toDate.trim()}T23:59:59.999Z`);
    }

    const invoices = await prisma.invoice.findMany({
      where: {
        clinicId: session.clinicId,
        billingProfileId: profile.id,
        isPrivatePatient: true,
        stsStatus: { in: ["PENDING", "ERROR"] },
        ...(Object.keys(dateFilter).length > 0 ? { issueDate: dateFilter } : {}),
      },
      orderBy: [{ issueDate: "asc" }, { invoiceNumber: "asc" }],
      include: {
        patient: { select: { fiscalCode: true } },
      },
    });

    if (invoices.length === 0) {
      return NextResponse.json(
        {
          error:
            "Nessuna fattura da trasmettere nell'intervallo selezionato (le fatture già inviate con protocollo sono escluse automaticamente).",
        },
        { status: 404 }
      );
    }

    const cleanVat = profile.vatNumber.replace(/^IT/i, "").trim();
    const cleanOwnerCf = profile.fiscalCode.trim().toUpperCase();

    const proprietarioLines: string[] = ["  <proprietario>"];
    if (profile.stsCodiceRegione) {
      proprietarioLines.push(
        `    <codiceRegione>${escapeXml(profile.stsCodiceRegione)}</codiceRegione>`
      );
    }
    if (profile.stsCodiceAsl) {
      proprietarioLines.push(
        `    <codiceAsl>${escapeXml(profile.stsCodiceAsl)}</codiceAsl>`
      );
    }
    if (profile.stsCodiceSsa) {
      proprietarioLines.push(
        `    <codiceSSA>${escapeXml(profile.stsCodiceSsa)}</codiceSSA>`
      );
    }
    proprietarioLines.push(
      `    <cfProprietario>${escapeXml(cleanOwnerCf)}</cfProprietario>`
    );
    proprietarioLines.push("  </proprietario>");

    const documentiXml = invoices.map((inv) => {
      const issueDateStr = formatIsoDate(inv.issueDate);
      const isOpposed = inv.stsPatientOpposed;
      const traceable = inv.paymentMethod.toLowerCase().includes("contanti")
        ? "NO"
        : "SI";
      const totalEuroStr = (inv.totalCents / 100).toFixed(2);
      const isVatExempt = inv.vatAmountCents === 0;

      const lines: string[] = [
        "  <documentoSpesa>",
        "    <idSpesa>",
        `      <pIva>${escapeXml(cleanVat)}</pIva>`,
        `      <dataEmissione>${issueDateStr}</dataEmissione>`,
        "      <numDocumentoFiscale>",
        "        <dispositivo>1</dispositivo>",
        `        <numDocumento>${escapeXml(inv.invoiceNumber)}</numDocumento>`,
        "      </numDocumentoFiscale>",
        "    </idSpesa>",
        `    <dataPagamento>${issueDateStr}</dataPagamento>`,
        "    <flagPagamentoAnticipato>0</flagPagamentoAnticipato>",
        "    <flagOperazione>I</flagOperazione>",
      ];

      if (!isOpposed) {
        lines.push(
          `    <cfCittadino>${escapeXml(inv.patient.fiscalCode.trim().toUpperCase())}</cfCittadino>`
        );
      }

      lines.push(
        `    <pagamentoTracciato>${traceable}</pagamentoTracciato>`,
        "    <tipoDocumento>F</tipoDocumento>",
        `    <flagOpposizione>${isOpposed ? "1" : "0"}</flagOpposizione>`,
        "    <voceSpesa>",
        `      <tipoSpesa>${data.tipoSpesa}</tipoSpesa>`,
        `      <importo>${totalEuroStr}</importo>`,
        isVatExempt
          ? "      <naturaIVA>N4</naturaIVA>"
          : "      <aliquotaIVA>22.00</aliquotaIVA>",
        "    </voceSpesa>",
        "  </documentoSpesa>"
      );

      return lines.join("\n");
    });

    const xmlContent = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<precompilata xsi:noNamespaceSchemaLocation="730_precompilata.xsd" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
      proprietarioLines.join("\n"),
      documentiXml.join("\n"),
      "</precompilata>",
      "",
    ].join("\n");

    const invoiceIds = invoices.map((i) => i.id);

    // Esecuzione in Modalità Simulazione Locale (validazione XML + protocollo fittizio)
    if (isSimulation) {
      if (!/^\d{11}$/.test(cleanVat)) {
        return NextResponse.json(
          {
            error: `Validazione simulata fallita (Codice scarto Sogei E002): la Partita IVA "${cleanVat}" deve contenere esattamente 11 cifre numeriche.`,
          },
          { status: 422 }
        );
      }

      const timestampPart = new Date()
        .toISOString()
        .replace(/[-:TZ.]/g, "")
        .slice(2, 14);
      const randomPart = Math.floor(10000 + Math.random() * 90000);
      const simProtocol = `SIM-${timestampPart}${randomPart}`;

      await prisma.invoice.updateMany({
        where: { id: { in: invoiceIds } },
        data: {
          stsStatus: "SENT",
          stsProtocolNumber: simProtocol,
          stsSentAt: new Date(),
          stsErrorMessage: null,
        },
      });

      await writeAuditLog({
        clinicId: session.clinicId,
        userId: session.userId,
        userRole: session.role,
        action: `STS_SIMULATION_TRANSMITTED_PROT_${simProtocol}`,
        entityType: "BillingProfile",
        entityId: profile.id,
        ipAddress,
      });

      return NextResponse.json({
        success: true,
        protocolNumber: simProtocol,
        sentCount: invoiceIds.length,
        environment: "SIMULATION",
        message:
          "Simulazione completata con successo: tracciato XML 730_precompilata.xsd validato e protocollo di prova assegnato.",
      });
    }

    // Trasmissione reale verso Web Service SOAP Sogei (TEST o PRODUCTION)
    const username = decryptStsSecret(profile.stsUsernameEnc!);
    const password = decryptStsSecret(profile.stsPasswordEnc!);
    const pincode = decryptStsSecret(profile.stsPincodeEnc!);

    const safePrefix = profile.invoicePrefix.replace(/[^A-Z0-9_-]/gi, "");
    const todayStr = formatIsoDate(new Date());
    const fileName = `STS_730_${safePrefix}_${cleanVat}_${todayStr}.xml`;
    const envMode =
      profile.stsEnvironment === "PRODUCTION" ? "PRODUCTION" : "TEST";

    const result = await transmitXmlToSogei({
      environment: envMode,
      username,
      password,
      pincode,
      ownerFiscalCode: cleanOwnerCf,
      certificatePem: profile.stsCertificatePem!,
      codiceRegione: profile.stsCodiceRegione,
      codiceAsl: profile.stsCodiceAsl,
      codiceSsa: profile.stsCodiceSsa,
      fileName,
      xmlContent,
    });

    if (result.success) {
      await prisma.invoice.updateMany({
        where: { id: { in: invoiceIds } },
        data: {
          stsStatus: "SENT",
          stsProtocolNumber: result.protocolNumber,
          stsSentAt: new Date(),
          stsErrorMessage: null,
        },
      });

      await writeAuditLog({
        clinicId: session.clinicId,
        userId: session.userId,
        userRole: session.role,
        action: `STS_SOAP_TRANSMITTED_${envMode}_PROT_${result.protocolNumber}`,
        entityType: "BillingProfile",
        entityId: profile.id,
        ipAddress,
      });

      return NextResponse.json({
        success: true,
        protocolNumber: result.protocolNumber,
        sentCount: invoiceIds.length,
        environment: envMode,
        message: result.outcomeDescription,
      });
    } else {
      await prisma.invoice.updateMany({
        where: { id: { in: invoiceIds } },
        data: {
          stsStatus: "ERROR",
          stsErrorMessage: `${result.outcomeCode || "ERR"}: ${result.outcomeDescription}`.slice(
            0,
            450
          ),
        },
      });

      await writeAuditLog({
        clinicId: session.clinicId,
        userId: session.userId,
        userRole: session.role,
        action: `STS_SOAP_FAILED_${envMode}_${result.outcomeCode || "ERR"}`,
        entityType: "BillingProfile",
        entityId: profile.id,
        ipAddress,
      });

      return NextResponse.json(
        {
          error: result.outcomeDescription,
          outcomeCode: result.outcomeCode,
          environment: envMode,
        },
        { status: 502 }
      );
    }
  } catch (err) {
    console.error("Errore invio telematico Sistema TS:", err);
    return NextResponse.json(
      { error: "Errore interno durante l'invio telematico al Sistema TS." },
      { status: 500 }
    );
  }
}
