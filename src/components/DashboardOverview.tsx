"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Users,
  Receipt,
  ShieldCheck,
  Plus,
  Clock,
  Cpu,
  FileText,
  Printer,
  Scale,
  Lock,
  ArrowRight,
  X,
  CheckCircle2,
} from "lucide-react";

export interface TodayAppointmentItem {
  id: string;
  startTime: string;
  endTime: string;
  status: string;
  departmentName: string;
  departmentColor: string;
  professionalName: string;
  patientName: string;
  machineName: string | null;
}

export interface RecentInvoiceItem {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  totalCents: number;
  issuerName: string;
  issuerType: "CLINIC" | "DOCTOR";
  patientName: string;
  stsStatus: string;
  stsProtocolNumber: string | null;
  stsPatientOpposed: boolean;
}

interface Props {
  clinicName: string;
  clinicFiscalInfo: {
    businessName: string;
    vatNumber: string;
    fullAddress: string;
  } | null;
  userName: string;
  userRole: "CLINIC_ADMIN" | "DOCTOR" | "STAFF";
  todayAppointments: TodayAppointmentItem[];
  totalPatientsCount: number;
  pendingStsInvoicesCount: number;
  totalAuditLogsCount: number;
  recentInvoices: RecentInvoiceItem[];
}

type LegalDocType = "PRIVACY_ART13" | "DPA_ART28" | "NON_MDR_DECLARATION";

export default function DashboardOverview({
  clinicName,
  clinicFiscalInfo,
  userName,
  userRole,
  todayAppointments,
  totalPatientsCount,
  pendingStsInvoicesCount,
  totalAuditLogsCount,
  recentInvoices,
}: Props) {
  const [selectedLegalDoc, setSelectedLegalDoc] =
    useState<LegalDocType | null>(null);

  const titolareName = clinicFiscalInfo?.businessName || clinicName;
  const titolarePiva = clinicFiscalInfo?.vatNumber || "[Inserire P.IVA]";
  const titolareAddress =
    clinicFiscalInfo?.fullAddress || "[Inserire Indirizzo Sede Legale]";

  function getLegalDocumentContent(type: LegalDocType): {
    title: string;
    subtitle: string;
    sections: { heading: string; body: string }[];
  } {
    if (type === "PRIVACY_ART13") {
      return {
        title: "Informativa sul Trattamento dei Dati Personali e Sanitari",
        subtitle:
          "Ai sensi dell'art. 13 del Regolamento (UE) 2016/679 (GDPR) e del D.Lgs. 196/2003",
        sections: [
          {
            heading: "1. Titolare del Trattamento",
            body: `Il Titolare del trattamento dei dati personali è ${titolareName} (P.IVA ${titolarePiva}), con sede in ${titolareAddress}.`,
          },
          {
            heading: "2. Finalità e Base Giuridica (Art. 6 e Art. 9 GDPR)",
            body: "I dati anagrafici e particolari relativi allo stato di salute sono trattati esclusivamente per: a) erogazione di prestazioni diagnostiche, terapeutiche e ambulatoriali (Art. 9, par. 2, lett. h GDPR); b) gestione prenotazioni, accettazione e refertazione; c) adempimenti fiscali, contabili e trasmissione al Sistema Tessera Sanitaria (DM 31/07/2015).",
          },
          {
            heading: "3. Modalità di Protezione e Riservatezza",
            body: "I dati anagrafici sono archiviati separatamente dai referti clinici, i quali sono protetti mediante cifratura forte AES-256-GCM su server ubicati nell'Unione Europea. L'accesso ai referti clinici è riservato esclusivamente al personale sanitario autorizzato tramite autenticazione a due fattori (2FA) ed è sottoposto a tracciamento immutabile (Audit Log). Le fatture sanitarie verso pazienti privati non transitano attraverso il Sistema di Interscambio (SdI) in conformità all'art. 10-bis del D.L. 119/2018.",
          },
          {
            heading: "4. Opposizione al Sistema Tessera Sanitaria e Diritti dell'Interessato",
            body: "Il paziente ha facoltà di esercitare opposizione alla trasmissione delle spese sanitarie al Sistema TS prima dell'emissione della fattura. In qualunque momento l'interessato può esercitare i diritti di accesso, rettifica, limitazione o opposizione rivolgendosi al Titolare del trattamento.",
          },
        ],
      };
    }

    if (type === "DPA_ART28") {
      return {
        title: "Atto di Nomina a Responsabile del Trattamento (DPA)",
        subtitle:
          "Ai sensi dell'art. 28 del Regolamento (UE) 2016/679 (GDPR)",
        sections: [
          {
            heading: "1. Oggetto e Designazione",
            body: `Il Titolare del trattamento ${titolareName} (P.IVA ${titolarePiva}) designa il fornitore dell'infrastruttura cloud/database quale Responsabile del trattamento per la custodia tecnica degli archivi gestionali e sanitari.`,
          },
          {
            heading: "2. Ubicazione Dati nell'Unione Europea",
            body: "Il Responsabile garantisce che la conservazione dei database e dei relativi backup avvenga esclusivamente all'interno dello Spazio Economico Europeo (Regione EU / Francoforte), senza trasferimenti verso Paesi terzi privi di decisione di adeguatezza.",
          },
          {
            heading: "3. Misure Tecniche e Organizzative (Art. 32 GDPR)",
            body: "Il trattamento avviene nel rispetto delle seguenti garanzie: cifratura dei dati in transito (TLS 1.3) e a riposo (AES-256), separazione logica multi-tenant, segregazione dei ruoli (RBAC), autenticazione forte a due fattori (TOTP) e registrazione cronologica degli accessi mediante catena crittografica SHA-256.",
          },
        ],
      };
    }

    return {
      title: "Dichiarazione Tecnica di Qualificazione Software (Non-MDR)",
      subtitle:
        "Esclusione dalla qualifica di Dispositivo Medico ai sensi del Regolamento (UE) 2017/745 (MDR)",
      sections: [
        {
          heading: "1. Destinazione d'Uso Esclusivamente Amministrativa",
          body: `Il presente sistema gestionale in uso presso ${titolareName} è progettato e configurato esclusivamente per finalità amministrative, organizzative, di prenotazione agende, contabilità sanitaria (fatturazione e Sistema TS) e archiviazione documentale di referti redatti autonomamente dal medico.`,
        },
        {
          heading: "2. Assenza di Funzioni Cliniche o Decisionali (MDCG 2019-11)",
          body: "In conformità alle linee guida europee MDCG 2019-11, il software non esegue alcuna elaborazione attiva su immagini o segnali fisiologici, non calcola punteggi diagnostici o terapeutici, non genera allarmi clinici automatici e non fornisce supporto decisionale medico (CDSS). Pertanto non costituisce Dispositivo Medico (SaMD) ai sensi dell'art. 2 del Regolamento (UE) 2017/745.",
        },
        {
          heading: "3. Responsabilità Clinica",
          body: "Ogni valutazione anamnestica, diagnostica e prescrittiva rimane sotto la piena ed esclusiva responsabilità professionale del medico abilitato.",
        },
      ],
    };
  }

  function printLegalDocument(type: LegalDocType) {
    const doc = getLegalDocumentContent(type);
    const todayStr = new Date().toLocaleDateString("it-IT");

    const sectionsHtml = doc.sections
      .map(
        (s) => `
        <div style="margin-bottom: 18px;">
          <h3 style="font-size: 13px; font-weight: 700; margin: 0 0 6px 0; color: #0f172a;">${s.heading}</h3>
          <p style="font-size: 12.5px; line-height: 1.55; margin: 0; color: #334155;">${s.body}</p>
        </div>`
      )
      .join("");

    const signatureBlock =
      type === "PRIVACY_ART13"
        ? `<div style="margin-top: 36px; padding-top: 16px; border-top: 1px solid #cbd5e1; font-size: 12px;">
            <p><strong>Presa visione e consenso al trattamento (Art. 9 GDPR):</strong></p>
            <p style="margin-top: 10px;">Luogo e data: ________________________ &nbsp;&nbsp;&nbsp;&nbsp; Firma del Paziente: ________________________________</p>
            <p style="margin-top: 14px;">[ &nbsp; ] Acconsento &nbsp;&nbsp;&nbsp; [ &nbsp; ] Non acconsento (Opposizione) all'invio delle spese sanitarie al Sistema TS (730 precompilata).</p>
          </div>`
        : `<div style="margin-top: 36px; padding-top: 16px; border-top: 1px solid #cbd5e1; font-size: 12px;">
            <p>Documento generato il ${todayStr} — ${titolareName} (P.IVA ${titolarePiva})</p>
          </div>`;

    const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <title>${doc.title}</title>
  <style>
    @page { size: A4; margin: 20mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 20px; }
    .head { border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 24px; }
    h1 { font-size: 19px; margin: 0 0 4px 0; }
    .sub { font-size: 12px; color: #475569; margin: 0; }
  </style>
</head>
<body>
  <div class="head">
    <h1>${doc.title}</h1>
    <p class="sub">${doc.subtitle}</p>
  </div>
  ${sectionsHtml}
  ${signatureBlock}
</body>
</html>`;

    const existing = document.getElementById("legal-print-frame");
    if (existing) existing.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "legal-print-frame";
    iframe.style.position = "fixed";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (!frameDoc) return;
    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 200);
  }

  const activeDoc = selectedLegalDoc
    ? getLegalDocumentContent(selectedLegalDoc)
    : null;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* INTESTAZIONE OPERATIVA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Benvenuto, {userName}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Panoramica operativa di <strong>{clinicName}</strong> •{" "}
            {new Date().toLocaleDateString("it-IT", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/calendario"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 text-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Prenota Visita</span>
          </Link>
          <Link
            href="/dashboard/pazienti"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold px-4 py-2.5 text-xs transition"
          >
            <Users className="w-4 h-4 text-blue-600" />
            <span>Archivio Pazienti</span>
          </Link>
          <Link
            href="/dashboard/fatturazione"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold px-4 py-2.5 text-xs transition"
          >
            <Receipt className="w-4 h-4 text-emerald-600" />
            <span>Emetti Fattura</span>
          </Link>
        </div>
      </div>

      {/* SCHEDE KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/dashboard/calendario"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-400 transition space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Visite in Agenda Oggi
            </span>
            <Calendar className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            {todayAppointments.length}
          </p>
          <p className="text-xs text-blue-600 font-medium flex items-center gap-1">
            <span>Apri calendario reparti</span>
            <ArrowRight className="w-3 h-3" />
          </p>
        </Link>

        <Link
          href="/dashboard/pazienti"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-400 transition space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Pazienti Registrati
            </span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            {totalPatientsCount}
          </p>
          <p className="text-xs text-slate-500">
            Cartelle cliniche cifrate AES-256
          </p>
        </Link>

        <Link
          href="/dashboard/fatturazione"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-400 transition space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Fatture da Inviare a STS
            </span>
            <Receipt className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            {pendingStsInvoicesCount}
          </p>
          <p className="text-xs text-emerald-700 font-medium">
            Blocco invio SdI B2C attivo
          </p>
        </Link>

        <Link
          href={
            userRole === "CLINIC_ADMIN"
              ? "/dashboard/audit"
              : "/dashboard/calendario"
          }
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-400 transition space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Sicurezza & Audit Log
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            {totalAuditLogsCount}
          </p>
          <p className="text-xs text-slate-500">
            Eventi tracciati SHA-256 • 2FA Attiva
          </p>
        </Link>
      </div>

      {/* SEZIONE CENTRALE: AGENDA DI OGGI & ULTIME FATTURE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Appuntamenti di Oggi */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <span>Appuntamenti di Oggi ({todayAppointments.length})</span>
            </h2>
            <Link
              href="/dashboard/calendario"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Vedi tutti →
            </Link>
          </div>

          {todayAppointments.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-500">
                Nessuna visita programmata per la giornata odierna.
              </p>
              <Link
                href="/dashboard/calendario"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Aggiungi un appuntamento in calendario</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {todayAppointments.map((apt) => {
                const start = new Date(apt.startTime).toLocaleTimeString(
                  "it-IT",
                  { hour: "2-digit", minute: "2-digit" }
                );
                const end = new Date(apt.endTime).toLocaleTimeString("it-IT", {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                return (
                  <div
                    key={apt.id}
                    style={{ borderLeftColor: apt.departmentColor }}
                    className="rounded-xl border border-slate-200 border-l-4 p-3.5 bg-slate-50/60 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                        <span className="font-mono">
                          {start}–{end}
                        </span>
                        <span>•</span>
                        <span className="truncate">{apt.patientName}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 truncate">
                        <strong>{apt.departmentName}</strong> —{" "}
                        {apt.professionalName}
                      </p>
                    </div>
                    {apt.machineName && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-semibold text-blue-700 shrink-0">
                        <Cpu className="w-3 h-3" />
                        <span>{apt.machineName}</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Ultime Fatture & Stato Sistema TS */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-600" />
              <span>Ultime Fatture & Stato Sistema TS</span>
            </h2>
            <Link
              href="/dashboard/fatturazione"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Gestione fatture →
            </Link>
          </div>

          {recentInvoices.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-500">
                Nessuna fattura sanitaria ancora emessa.
              </p>
              <Link
                href="/dashboard/fatturazione"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Configura profili fiscali ed emetti fattura</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <span className="font-mono">{inv.invoiceNumber}</span>
                      <span>•</span>
                      <span className="truncate">{inv.patientName}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      Emittente: {inv.issuerName} (
                      {inv.issuerType === "CLINIC" ? "Ambulatorio" : "Medico"})
                    </p>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    <p className="text-xs font-bold text-slate-900">
                      {(inv.totalCents / 100).toLocaleString("it-IT", {
                        style: "currency",
                        currency: "EUR",
                      })}
                    </p>
                    {inv.stsStatus === "SENT" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Prot. {inv.stsProtocolNumber}</span>
                      </span>
                    ) : (
                      <span className="inline-block rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        Da inviare STS
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SEZIONE NORMATIVA: CONFORMITÀ NON-MDR (REG. UE 2017/745) & MODELLI GDPR */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1 max-w-3xl">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                Conformità Normativa Italiana & Europea (GDPR • Sistema TS • Esclusione MDR)
              </h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>Dichiarazione Non-MDR (Regolamento UE 2017/745):</strong>{" "}
              Questo gestionale svolge esclusivamente funzioni amministrative, organizzative, contabili e di archiviazione documentale. Non effettua elaborazioni diagnostiche, non calcola parametri clinici e non fornisce supporto decisionale medico (CDSS): <strong>non costituisce Dispositivo Medico (SaMD)</strong>.
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 shrink-0">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span>Hosting EU • AES-256 • Divieto SdI B2C</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setSelectedLegalDoc("PRIVACY_ART13")}
            className="flex items-center justify-between rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 p-3.5 text-left transition"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="w-4 h-4 text-blue-600 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Informativa Privacy Pazienti
                </p>
                <p className="text-[11px] text-slate-500">
                  Modulo Art. 13 GDPR + Opposizione STS
                </p>
              </div>
            </div>
            <Printer className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setSelectedLegalDoc("DPA_ART28")}
            className="flex items-center justify-between rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 p-3.5 text-left transition"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Accordo DPA (Art. 28 GDPR)
                </p>
                <p className="text-[11px] text-slate-500">
                  Nomina Responsabile & Garanzie EU
                </p>
              </div>
            </div>
            <Printer className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setSelectedLegalDoc("NON_MDR_DECLARATION")}
            className="flex items-center justify-between rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 p-3.5 text-left transition"
          >
            <div className="flex items-center gap-2.5">
              <Scale className="w-4 h-4 text-purple-600 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Dichiarazione Non-MDR
                </p>
                <p className="text-[11px] text-slate-500">
                  Esclusione Reg. UE 2017/745 (MDCG 2019-11)
                </p>
              </div>
            </div>
            <Printer className="w-4 h-4 text-slate-400" />
          </button>
        </div>
      </div>

      {/* MODALE VISUALIZZAZIONE E STAMPA DOCUMENTI NORMATIVI */}
      {selectedLegalDoc && activeDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {activeDoc.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeDoc.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLegalDoc(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {activeDoc.sections.map((sec, idx) => (
                <div key={idx} className="space-y-1">
                  <h4 className="text-xs font-bold text-slate-900">
                    {sec.heading}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {sec.body}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedLegalDoc(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Chiudi
              </button>
              <button
                type="button"
                onClick={() => printLegalDocument(selectedLegalDoc)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>Stampa / Salva PDF A4</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
