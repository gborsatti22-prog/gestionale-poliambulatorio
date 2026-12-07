import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

const exportStsXmlSchema = z.object({
  billingProfileId: z.string().uuid("Seleziona un soggetto emittente valido"),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  tipoSpesa: z.enum(["SR", "SP", "IC", "AA"]).default("SR"),
  codiceRegione: z.string().trim().max(3).optional(),
  codiceAsl: z.string().trim().max(3).optional(),
  codiceSsa: z.string().trim().max(10).optional(),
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

function isTraceablePayment(method: string): boolean {
  const lower = method.toLowerCase();
  return !lower.includes("contanti");
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = exportStsXmlSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Parametri tracciato XML non validi" },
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
        ...(Object.keys(dateFilter).length > 0 ? { issueDate: dateFilter } : {}),
      },
      orderBy: [{ issueDate: "asc" }, { invoiceNumber: "asc" }],
      include: {
        patient: {
          select: {
            fiscalCode: true,
          },
        },
      },
    });

    if (invoices.length === 0) {
      return NextResponse.json(
        {
          error:
            "Nessuna fattura sanitaria trovata per il soggetto emittente e l'intervallo di date selezionati.",
        },
        { status: 404 }
      );
    }

    const cleanVat = profile.vatNumber.replace(/^IT/i, "").trim();
    const cleanOwnerCf = profile.fiscalCode.trim().toUpperCase();

    const proprietarioLines: string[] = ["  <proprietario>"];
    if (data.codiceRegione) {
      proprietarioLines.push(
        `    <codiceRegione>${escapeXml(data.codiceRegione.toUpperCase())}</codiceRegione>`
      );
    }
    if (data.codiceAsl) {
      proprietarioLines.push(
        `    <codiceAsl>${escapeXml(data.codiceAsl.toUpperCase())}</codiceAsl>`
      );
    }
    if (data.codiceSsa) {
      proprietarioLines.push(
        `    <codiceSSA>${escapeXml(data.codiceSsa.toUpperCase())}</codiceSSA>`
      );
    }
    proprietarioLines.push(
      `    <cfProprietario>${escapeXml(cleanOwnerCf)}</cfProprietario>`
    );
    proprietarioLines.push("  </proprietario>");

    const documentiXml = invoices.map((inv) => {
      const issueDateStr = formatIsoDate(inv.issueDate);
      const isOpposed = inv.stsPatientOpposed;
      const traceable = isTraceablePayment(inv.paymentMethod) ? "SI" : "NO";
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

      // Regola Garante Privacy / MEF: in caso di opposizione il CF cittadino NON va inserito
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

    const xmlOutput = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<precompilata xsi:noNamespaceSchemaLocation="730_precompilata.xsd" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
      proprietarioLines.join("\n"),
      documentiXml.join("\n"),
      "</precompilata>",
      "",
    ].join("\n");

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: `STS_XML_GENERATED_${profile.type}_COUNT_${invoices.length}`,
      entityType: "BillingProfile",
      entityId: profile.id,
      ipAddress,
    });

    const safePrefix = profile.invoicePrefix.replace(/[^A-Z0-9_-]/gi, "");
    const todayStr = formatIsoDate(new Date());
    const fileName = `STS_730_${safePrefix}_${cleanVat}_${todayStr}.xml`;

    return new NextResponse(xmlOutput, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-STS-Documents-Count": String(invoices.length),
      },
    });
  } catch (err) {
    console.error("Errore generazione XML Sistema TS:", err);
    return NextResponse.json(
      { error: "Errore interno durante la generazione del tracciato XML Sistema TS." },
      { status: 500 }
    );
  }
}
