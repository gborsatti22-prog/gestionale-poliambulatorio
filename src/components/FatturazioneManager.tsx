"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Receipt,
  Building2,
  Stethoscope,
  Plus,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Printer,
  Download,
  Lock,
  X,
  FileCode2,
  Send,
  KeyRound,
} from "lucide-react";

export interface BillingProfileItem {
  id: string;
  type: "CLINIC" | "DOCTOR";
  doctorUserId: string | null;
  doctorName: string | null;
  businessName: string;
  vatNumber: string;
  fiscalCode: string;
  address: string;
  city: string;
  zipCode: string;
  iban: string | null;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  stsEnvironment?: "SIMULATION" | "TEST" | "PRODUCTION";
  stsConfigured?: boolean;
  stsCodiceRegione?: string | null;
  stsCodiceAsl?: string | null;
  stsCodiceSsa?: string | null;
}

export interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  description: string;
  subtotalCents: number;
  vatAmountCents: number;
  stampDutyCents: number;
  totalCents: number;
  vatExemptionClause: string | null;
  paymentMethod: string;
  stsPatientOpposed: boolean;
  isPrivatePatient: boolean;
  stsStatus?: string;
  stsProtocolNumber?: string | null;
  stsSentAt?: string | null;
  stsErrorMessage?: string | null;
  issuerType: "CLINIC" | "DOCTOR";
  issuerBusinessName: string;
  issuerVatNumber: string;
  issuerFiscalCode: string;
  issuerFullAddress: string;
  issuerIban: string | null;
  patientName: string;
  patientFiscalCode: string;
  patientAddress: string | null;
}

export interface DoctorOption {
  id: string;
  firstName: string;
  lastName: string;
}

export interface PatientBillingOption {
  id: string;
  firstName: string;
  lastName: string;
  fiscalCode: string;
  address: string | null;
  stsAllowed: boolean;
}

export interface UnbilledAppointmentOption {
  id: string;
  startTime: string;
  endTime: string;
  patientId: string;
  patientName: string;
  professionalId: string;
  professionalName: string;
  departmentName: string;
  serviceName: string | null;
  estimatedEuro: number | null;
  isVatExempt: boolean;
}

interface Props {
  billingProfiles: BillingProfileItem[];
  invoices: InvoiceItem[];
  doctors: DoctorOption[];
  patients: PatientBillingOption[];
  unbilledAppointments: UnbilledAppointmentOption[];
  currentUserRole: "CLINIC_ADMIN" | "DOCTOR" | "STAFF";
  clinicName: string;
}

const TRACEABLE_METHODS = [
  "POS / Carta di Credito-Debito",
  "Bonifico Bancario",
  "Assegno Bancario / Circolare",
  "Contanti (NO detrazione 730 salvo deroghe)",
];

export default function FatturazioneManager({
  billingProfiles,
  invoices,
  doctors,
  patients,
  unbilledAppointments,
  currentUserRole,
  clinicName,
}: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"fatture" | "profili">("fatture");

  // Stato emissione nuova fattura
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    billingProfiles[0]?.id ?? ""
  );
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>("");
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    patients[0]?.id ?? ""
  );
  const activeProfileId = billingProfiles.some((bp) => bp.id === selectedProfileId) ? selectedProfileId : (billingProfiles[0]?.id ?? "");
  const activePatientId = patients.some((p) => p.id === selectedPatientId) ? selectedPatientId : (patients[0]?.id ?? "");
  const [description, setDescription] = useState<string>(
    "Visita specialistica ambulatoriale"
  );
  const [subtotalEuro, setSubtotalEuro] = useState<string>("100.00");
  const [isVatExempt, setIsVatExempt] = useState<boolean>(true);
  const [applyStampDuty, setApplyStampDuty] = useState<boolean>(true);
  const [paymentMethod, setPaymentMethod] = useState<string>(TRACEABLE_METHODS[0]);
  const [stsOpposed, setStsOpposed] = useState<boolean>(() => {
    const firstP = patients[0];
    return firstP ? !firstP.stsAllowed : false;
  });

  // Modale anteprima / stampa fattura
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceItem | null>(null);

  // Stato configurazione profili emittenti
  const existingClinicProfile = billingProfiles.find((p) => p.type === "CLINIC");
  const [profileType, setProfileType] = useState<"CLINIC" | "DOCTOR">(
    currentUserRole === "DOCTOR" ? "DOCTOR" : "CLINIC"
  );
  const [profileDoctorId, setProfileDoctorId] = useState<string>(
    doctors[0]?.id ?? ""
  );
  const [businessName, setBusinessName] = useState<string>(
    existingClinicProfile?.businessName ?? clinicName
  );
  const [vatNumber, setVatNumber] = useState<string>(
    existingClinicProfile?.vatNumber ?? ""
  );
  const [fiscalCode, setFiscalCode] = useState<string>(
    existingClinicProfile?.fiscalCode ?? ""
  );
  const [address, setAddress] = useState<string>(
    existingClinicProfile?.address ?? ""
  );
  const [city, setCity] = useState<string>(existingClinicProfile?.city ?? "");
  const [zipCode, setZipCode] = useState<string>(
    existingClinicProfile?.zipCode ?? ""
  );
  const [iban, setIban] = useState<string>(existingClinicProfile?.iban ?? "");
  const [invoicePrefix, setInvoicePrefix] = useState<string>(
    existingClinicProfile?.invoicePrefix ?? "AMB"
  );
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState<string>(
    String(existingClinicProfile?.nextInvoiceNumber ?? 1)
  );
  const [profStsEnv, setProfStsEnv] = useState<"SIMULATION" | "TEST" | "PRODUCTION">(
    existingClinicProfile?.stsEnvironment ?? "SIMULATION"
  );
  const [profStsUsername, setProfStsUsername] = useState<string>("");
  const [profStsPassword, setProfStsPassword] = useState<string>("");
  const [profStsPincode, setProfStsPincode] = useState<string>("");
  const [profStsRegione, setProfStsRegione] = useState<string>(
    existingClinicProfile?.stsCodiceRegione ?? ""
  );
  const [profStsAsl, setProfStsAsl] = useState<string>(
    existingClinicProfile?.stsCodiceAsl ?? ""
  );
  const [profStsSsa, setProfStsSsa] = useState<string>(
    existingClinicProfile?.stsCodiceSsa ?? ""
  );
  const [profStsCertPem, setProfStsCertPem] = useState<string>("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Stato Generatore Tracciato XML Ufficiale Sistema TS (MEF)
  const [showStsXmlPanel, setShowStsXmlPanel] = useState(false);
  const [stsProfileId, setStsProfileId] = useState<string>(
    billingProfiles[0]?.id ?? ""
  );
  const [stsFromDate, setStsFromDate] = useState<string>(() => {
    const y = new Date().getFullYear();
    return `${y}-01-01`;
  });
  const [stsToDate, setStsToDate] = useState<string>(() => {
    const y = new Date().getFullYear();
    return `${y}-12-31`;
  });
  const [stsTipoSpesa, setStsTipoSpesa] = useState<"SR" | "SP" | "IC" | "AA">("SR");
  const [stsCodiceRegione, setStsCodiceRegione] = useState<string>("");
  const [stsCodiceAsl, setStsCodiceAsl] = useState<string>("");
  const [stsCodiceSsa, setStsCodiceSsa] = useState<string>("");
  const [stsXmlPreview, setStsXmlPreview] = useState<string | null>(null);

  function handleSelectAppointment(aptId: string) {
    setSelectedAppointmentId(aptId);
    if (!aptId) return;
    const apt = unbilledAppointments.find((a) => a.id === aptId);
    if (!apt) return;

    setSelectedPatientId(apt.patientId);
    const pat = patients.find((p) => p.id === apt.patientId);
    if (pat) {
      setStsOpposed(!pat.stsAllowed);
    }

    const dateLabel = new Date(apt.startTime).toLocaleDateString("it-IT");
    setDescription(
      `${apt.serviceName || "Prestazione specialistica"} (${apt.departmentName}) del ${dateLabel} - ${apt.professionalName}`
    );

    if (apt.estimatedEuro !== null) {
      setSubtotalEuro(apt.estimatedEuro.toFixed(2));
    }
    setIsVatExempt(apt.isVatExempt);

    // Se il medico ha un proprio profilo di fatturazione, selezionalo di default
    const doctorProfile = billingProfiles.find(
      (bp) => bp.type === "DOCTOR" && bp.doctorUserId === apt.professionalId
    );
    if (doctorProfile) {
      setSelectedProfileId(doctorProfile.id);
    }
  }

  function handleSelectPatient(patId: string) {
    setSelectedPatientId(patId);
    const pat = patients.find((p) => p.id === patId);
    if (pat) {
      setStsOpposed(!pat.stsAllowed);
    }
  }

  function loadDoctorProfileIntoForm(docId: string) {
    setProfileDoctorId(docId);
    const existing = billingProfiles.find(
      (p) => p.type === "DOCTOR" && p.doctorUserId === docId
    );
    const doc = doctors.find((d) => d.id === docId);
    if (existing) {
      setBusinessName(existing.businessName);
      setVatNumber(existing.vatNumber);
      setFiscalCode(existing.fiscalCode);
      setAddress(existing.address);
      setCity(existing.city);
      setZipCode(existing.zipCode);
      setIban(existing.iban ?? "");
      setInvoicePrefix(existing.invoicePrefix);
      setNextInvoiceNumber(String(existing.nextInvoiceNumber));
      setProfStsEnv(existing.stsEnvironment ?? "SIMULATION");
      setProfStsRegione(existing.stsCodiceRegione ?? "");
      setProfStsAsl(existing.stsCodiceAsl ?? "");
      setProfStsSsa(existing.stsCodiceSsa ?? "");
      setProfStsUsername("");
      setProfStsPassword("");
      setProfStsPincode("");
      setProfStsCertPem("");
    } else {
      setBusinessName(doc ? `Dott. ${doc.firstName} ${doc.lastName}` : "");
      setVatNumber("");
      setFiscalCode("");
      setAddress("");
      setCity("");
      setZipCode("");
      setIban("");
      setInvoicePrefix("MED");
      setNextInvoiceNumber("1");
      setProfStsEnv("SIMULATION");
      setProfStsRegione("");
      setProfStsAsl("");
      setProfStsSsa("");
      setProfStsUsername("");
      setProfStsPassword("");
      setProfStsPincode("");
      setProfStsCertPem("");
    }
  }

  function switchProfileFormType(nextType: "CLINIC" | "DOCTOR") {
    setProfileType(nextType);
    if (nextType === "CLINIC") {
      setBusinessName(existingClinicProfile?.businessName ?? clinicName);
      setVatNumber(existingClinicProfile?.vatNumber ?? "");
      setFiscalCode(existingClinicProfile?.fiscalCode ?? "");
      setAddress(existingClinicProfile?.address ?? "");
      setCity(existingClinicProfile?.city ?? "");
      setZipCode(existingClinicProfile?.zipCode ?? "");
      setIban(existingClinicProfile?.iban ?? "");
      setInvoicePrefix(existingClinicProfile?.invoicePrefix ?? "AMB");
      setNextInvoiceNumber(String(existingClinicProfile?.nextInvoiceNumber ?? 1));
      setProfStsEnv(existingClinicProfile?.stsEnvironment ?? "SIMULATION");
      setProfStsRegione(existingClinicProfile?.stsCodiceRegione ?? "");
      setProfStsAsl(existingClinicProfile?.stsCodiceAsl ?? "");
      setProfStsSsa(existingClinicProfile?.stsCodiceSsa ?? "");
      setProfStsUsername("");
      setProfStsPassword("");
      setProfStsPincode("");
      setProfStsCertPem("");
    } else if (doctors[0]) {
      loadDoctorProfileIntoForm(doctors[0].id);
    }
  }

  const calculatedTotals = useMemo(() => {
    const sub = parseFloat(subtotalEuro.replace(",", ".")) || 0;
    const vat = isVatExempt ? 0 : Number((sub * 0.22).toFixed(2));
    const stamp = isVatExempt && applyStampDuty && sub > 77.47 ? 2.0 : 0;
    const total = Number((sub + vat + stamp).toFixed(2));
    return { sub, vat, stamp, total };
  }, [subtotalEuro, isVatExempt, applyStampDuty]);

  async function handleSaveBillingProfile(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/billing-profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: profileType,
          doctorUserId: profileType === "DOCTOR" ? profileDoctorId : null,
          businessName,
          vatNumber,
          fiscalCode,
          address,
          city,
          zipCode,
          iban,
          invoicePrefix,
          nextInvoiceNumber: parseInt(nextInvoiceNumber, 10) || 1,
          stsEnvironment: profStsEnv,
          stsUsername: profStsUsername || null,
          stsPassword: profStsPassword || null,
          stsPincode: profStsPincode || null,
          stsCodiceRegione: profStsRegione || null,
          stsCodiceAsl: profStsAsl || null,
          stsCodiceSsa: profStsSsa || null,
          stsCertificatePem: profStsCertPem || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore nel salvataggio del profilo fiscale");
        return;
      }
      setSuccess("Profilo fiscale salvato e pronto per l'emissione fatture.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleIssueInvoice(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billingProfileId: activeProfileId,
          patientId: activePatientId,
          appointmentId: selectedAppointmentId || null,
          description,
          subtotalEuro: parseFloat(subtotalEuro.replace(",", ".")) || 0,
          isVatExempt,
          applyStampDuty,
          paymentMethod,
          stsPatientOpposed: stsOpposed,
          isPrivatePatient: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore durante l'emissione della fattura");
        return;
      }
      setSelectedAppointmentId("");
      setSuccess(
        "Fattura sanitaria emessa (esclusa da SdI B2C a norma di legge e predisposta per Sistema TS)."
      );
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetSimulatedSts() {
    const targetProfileId = billingProfiles.some((bp) => bp.id === stsProfileId)
      ? stsProfileId
      : billingProfiles[0]?.id ?? "";

    if (!targetProfileId) return;

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/invoices/send-sts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billingProfileId: targetProfileId,
          resetSimulation: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Impossibile azzerare la simulazione.");
        return;
      }
      setSuccess(`Simulazione azzerata (${data.resetCount} fatture riportate allo stato Da inviare).`);
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDirectSendToSts() {
    const targetProfileId = billingProfiles.some((bp) => bp.id === stsProfileId)
      ? stsProfileId
      : billingProfiles[0]?.id ?? "";

    const targetProfile = billingProfiles.find((bp) => bp.id === targetProfileId);
    if (!targetProfile) {
      setError("Seleziona un soggetto emittente.");
      return;
    }

    if (!targetProfile.stsConfigured) {
      setError(
        "Configura prima le credenziali Sistema TS (Utente, Password, PINCODE e certificato SanitelCF.cer) nella scheda 'Profili Fiscali'."
      );
      return;
    }

    if (targetProfile.stsEnvironment === "PRODUCTION") {
      const ok = window.confirm(
        "ATTENZIONE: il profilo selezionato è impostato su PRODUZIONE REALE Sogei. Confermi l'invio telematico ufficiale al Sistema Tessera Sanitaria?"
      );
      if (!ok) return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/invoices/send-sts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billingProfileId: targetProfileId,
          fromDate: stsFromDate,
          toDate: stsToDate,
          tipoSpesa: stsTipoSpesa,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invio telematico al Sistema TS non riuscito.");
        router.refresh();
        return;
      }

      setSuccess(
        `Invio telematico completato [${data.environment}]! Trasmessi ${data.sentCount} documenti — Numero Protocollo Sogei: ${data.protocolNumber}`
      );
      router.refresh();
    } catch {
      setError("Errore di rete durante il collegamento con i server Sogei.");
    } finally {
      setLoading(false);
    }
  }

  function handleCertFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const buffer = reader.result as ArrayBuffer;
      const bytes = new Uint8Array(buffer);
      const textDecoder = new TextDecoder("utf-8");
      const asText = textDecoder.decode(bytes);
      if (asText.includes("-----BEGIN CERTIFICATE-----")) {
        setProfStsCertPem(asText.trim());
      } else {
        let binary = "";
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const b64 = window.btoa(binary);
        const wrapped = b64.match(/.{1,64}/g)?.join("\n") || b64;
        setProfStsCertPem(
          `-----BEGIN CERTIFICATE-----\n${wrapped}\n-----END CERTIFICATE-----`
        );
      }
      setSuccess(`Certificato "${file.name}" caricato pronto per il salvataggio.`);
    };
    reader.readAsArrayBuffer(file);
  }

  async function handleGenerateStsXml(downloadFile: boolean) {
    const targetProfileId = billingProfiles.some((bp) => bp.id === stsProfileId)
      ? stsProfileId
      : billingProfiles[0]?.id ?? "";

    if (!targetProfileId) {
      setError("Configura prima almeno un profilo fiscale emittente.");
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/invoices/export-sts-xml", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billingProfileId: targetProfileId,
          fromDate: stsFromDate,
          toDate: stsToDate,
          tipoSpesa: stsTipoSpesa,
          codiceRegione: stsCodiceRegione || undefined,
          codiceAsl: stsCodiceAsl || undefined,
          codiceSsa: stsCodiceSsa || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Errore nella generazione del tracciato XML STS");
        return;
      }

      const xmlText = await res.text();
      const docsCount = res.headers.get("X-STS-Documents-Count") || "0";
      setStsXmlPreview(xmlText);

      if (downloadFile) {
        const disposition = res.headers.get("Content-Disposition") || "";
        const match = disposition.match(/filename="([^"]+)"/);
        const filename = match?.[1] || "tracciato_sistema_ts.xml";

        const blob = new Blob([xmlText], { type: "application/xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
        setSuccess(`Tracciato XML ufficiale Sistema TS generato e scaricato (${docsCount} documenti inclusi).`);
      } else {
        setSuccess(`Anteprima tracciato XML Sistema TS generata (${docsCount} documenti).`);
      }
      router.refresh();
    } catch {
      setError("Errore di rete durante la generazione del file XML.");
    } finally {
      setLoading(false);
    }
  }

  function handleExportStsCsv() {
    const header = [
      "NumeroFattura",
      "DataEmissione",
      "Emittente",
      "PIVA_Emittente",
      "CF_Paziente",
      "ImportoTotale_EUR",
      "ImpostaBollo_EUR",
      "MetodoPagamento",
      "Opposizione_STS",
    ].join(";");

    const rows = invoices.map((inv) =>
      [
        inv.invoiceNumber,
        new Date(inv.issueDate).toLocaleDateString("it-IT"),
        `"${inv.issuerBusinessName.replace(/"/g, '""')}"`,
        inv.issuerVatNumber,
        inv.stsPatientOpposed ? "OPPOSIZIONE_ESERCITATA" : inv.patientFiscalCode,
        (inv.totalCents / 100).toFixed(2).replace(".", ","),
        (inv.stampDutyCents / 100).toFixed(2).replace(".", ","),
        `"${inv.paymentMethod}"`,
        inv.stsPatientOpposed ? "SI" : "NO",
      ].join(";")
    );

    const csvContent = "\uFEFF" + [header, ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `prospetto_sistema_ts_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function formatEuro(cents: number) {
    return (cents / 100).toLocaleString("it-IT", {
      style: "currency",
      currency: "EUR",
    });
  }

  function escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function buildInvoiceHtml(inv: InvoiceItem, autoPrint: boolean): string {
    const issueDateStr = new Date(inv.issueDate).toLocaleDateString("it-IT");
    const subtotalStr = escapeHtml(formatEuro(inv.subtotalCents));
    const vatStr = escapeHtml(formatEuro(inv.vatAmountCents));
    const stampStr = escapeHtml(formatEuro(inv.stampDutyCents));
    const totalStr = escapeHtml(formatEuro(inv.totalCents));

    return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <title>Fattura ${escapeHtml(inv.invoiceNumber)}</title>
  <style>
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 24px;
      background: #ffffff;
      font-size: 13px;
      line-height: 1.5;
    }
    .toolbar {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-bottom: 20px;
      padding-bottom: 12px;
      border-bottom: 1px solid #e2e8f0;
    }
    .btn-print {
      background: #2563eb;
      color: #fff;
      border: none;
      padding: 10px 18px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }
    @media print {
      body { padding: 0; }
      .toolbar { display: none !important; }
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .doc-tag {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #475569;
      font-weight: 700;
    }
    .doc-title {
      font-size: 22px;
      font-weight: 800;
      margin: 4px 0 0 0;
    }
    .doc-meta {
      text-align: right;
      font-size: 13px;
    }
    .grid {
      display: flex;
      gap: 20px;
      margin-bottom: 28px;
    }
    .box {
      flex: 1;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 14px 16px;
      background: #f8fafc;
    }
    .box-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      margin: 0 0 6px 0;
      letter-spacing: 0.05em;
    }
    .box-name {
      font-size: 15px;
      font-weight: 700;
      margin: 0 0 4px 0;
    }
    .box p { margin: 2px 0; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
    }
    th {
      background: #f1f5f9;
      text-align: left;
      padding: 10px 12px;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
      font-size: 12px;
      text-transform: uppercase;
      color: #334155;
    }
    td {
      padding: 12px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .right { text-align: right; }
    .total-row td {
      background: #f8fafc;
      font-weight: 800;
      font-size: 15px;
      border-top: 2px solid #0f172a;
      border-bottom: 2px solid #0f172a;
    }
    .notes {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 14px 16px;
      background: #f8fafc;
      font-size: 11.5px;
      color: #334155;
    }
    .notes p { margin: 4px 0; }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn-print" onclick="window.print()">Stampa / Salva come PDF</button>
  </div>
  <div class="header">
    <div>
      <div class="doc-tag">Copia di Cortesia • Esclusa da SdI (Art. 10-bis DL 119/2018)</div>
      <h1 class="doc-title">Fattura Sanitaria N. ${escapeHtml(inv.invoiceNumber)}</h1>
    </div>
    <div class="doc-meta">
      <div><strong>Data emissione:</strong> ${escapeHtml(issueDateStr)}</div>
      <div><strong>Regime:</strong> ${inv.issuerType === "CLINIC" ? "Struttura Sanitaria" : "Libero Professionista"}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <div class="box-label">Soggetto Emittente</div>
      <div class="box-name">${escapeHtml(inv.issuerBusinessName)}</div>
      <p>${escapeHtml(inv.issuerFullAddress)}</p>
      <p class="mono">P.IVA: ${escapeHtml(inv.issuerVatNumber)}</p>
      <p class="mono">C.F.: ${escapeHtml(inv.issuerFiscalCode)}</p>
      ${inv.issuerIban ? `<p class="mono">IBAN: ${escapeHtml(inv.issuerIban)}</p>` : ""}
    </div>
    <div class="box">
      <div class="box-label">Intestatario / Paziente</div>
      <div class="box-name">${escapeHtml(inv.patientName)}</div>
      <p class="mono">C.F.: ${escapeHtml(inv.patientFiscalCode)}</p>
      ${inv.patientAddress ? `<p>${escapeHtml(inv.patientAddress)}</p>` : ""}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Descrizione Prestazione Sanitaria</th>
        <th class="right" style="width: 140px;">Importo</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${escapeHtml(inv.description)}</td>
        <td class="right">${subtotalStr}</td>
      </tr>
      ${
        inv.vatAmountCents > 0
          ? `<tr><td>IVA 22%</td><td class="right">${vatStr}</td></tr>`
          : ""
      }
      ${
        inv.stampDutyCents > 0
          ? `<tr><td>Imposta di bollo assolta in modo virtuale (DPR 642/1972)</td><td class="right">${stampStr}</td></tr>`
          : ""
      }
      <tr class="total-row">
        <td>TOTALE DOCUMENTO</td>
        <td class="right">${totalStr}</td>
      </tr>
    </tbody>
  </table>

  <div class="notes">
    ${inv.vatExemptionClause ? `<p>• ${escapeHtml(inv.vatExemptionClause)}.</p>` : ""}
    <p>• <strong>Modalità di pagamento:</strong> ${escapeHtml(inv.paymentMethod)}.</p>
    <p>• <strong>Sistema Tessera Sanitaria:</strong> ${
      inv.stsPatientOpposed
        ? "Il paziente ha esercitato opposizione alla trasmissione dei dati al Sistema TS (DM 31/07/2015)."
        : "Spesa sanitaria trasmessa al Sistema TS ai fini della dichiarazione dei redditi precompilata."
    }</p>
  </div>
  ${
    autoPrint
      ? `<script>
    window.addEventListener("load", function() {
      setTimeout(function() { window.focus(); window.print(); }, 150);
    });
  </script>`
      : ""
  }
</body>
</html>`;
  }

  function handlePrintInvoice(inv: InvoiceItem) {
    const html = buildInvoiceHtml(inv, false);
    const existingFrame = document.getElementById("invoice-print-frame");
    if (existingFrame) {
      existingFrame.remove();
    }

    const iframe = document.createElement("iframe");
    iframe.id = "invoice-print-frame";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (!frameDoc) {
      setError("Impossibile avviare l'anteprima di stampa nel browser.");
      return;
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        setError("Usa il pulsante 'Apri Foglio A4' per stampare o salvare il PDF.");
      }
    }, 200);
  }

  function handleOpenA4Tab(inv: InvoiceItem) {
    const html = buildInvoiceHtml(inv, true);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Fatturazione Sanitaria Duale & Sistema TS
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Emissione separata Ambulatorio o singolo Medico • Divieto invio SdI B2C (Art. 10-bis DL 119/2018) • Esenzione IVA Art. 10.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("fatture")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold border transition ${
              activeTab === "fatture"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            Emetti & Registro Fatture ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("profili")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold border transition ${
              activeTab === "profili"
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            Profili Fiscali ({billingProfiles.length})
          </button>
        </div>
      </div>

      {/* BANNER NORMATIVO CONFORMITÀ FISCALE */}
      <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-4 flex flex-wrap items-center justify-between gap-4 text-xs text-blue-900">
        <div className="flex items-center gap-3">
          <Lock className="w-5 h-5 text-blue-600 shrink-0" />
          <div>
            <p className="font-bold">
              Blocco invio Sistema di Interscambio (SdI) attivo per pazienti privati
            </p>
            <p className="text-blue-800 mt-0.5">
              A tutela della riservatezza sanitaria (Garante Privacy), le fatture verso persone fisiche non transitano su SdI ma vengono archiviate per il <strong>Sistema Tessera Sanitaria (STS)</strong> con copia di cortesia per il paziente.
            </p>
          </div>
        </div>
        {invoices.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowStsXmlPanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3.5 py-2 transition"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>{showStsXmlPanel ? "Chiudi Pannello XML STS" : "Tracciato XML Sistema TS"}</span>
            </button>
            <button
              type="button"
              onClick={handleExportStsCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-blue-300 hover:bg-blue-100 text-blue-900 font-semibold px-3.5 py-2 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Esporta CSV</span>
            </button>
          </div>
        )}
      </div>

      {/* PANNELLO GENERATORE TRACCIATO XML UFFICIALE SISTEMA TS (MEF) */}
      {showStsXmlPanel && billingProfiles.length > 0 && (
        <div className="bg-white rounded-2xl border border-blue-300 p-6 space-y-5 shadow-xs">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileCode2 className="w-5 h-5 text-blue-600" />
                <span>Generazione Tracciato XML Ufficiale Sistema Tessera Sanitaria (730_precompilata.xsd)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Genera il file XML conforme alle specifiche MEF/Sogei separato per Partita IVA emittente. Le fatture con opposizione paziente sono incluse senza Codice Fiscale (&lt;flagOpposizione&gt;1&lt;/flagOpposizione&gt;).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowStsXmlPanel(false)}
              className="text-slate-400 hover:text-slate-700 p-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Soggetto Emittente (P.IVA) *
              </label>
              <select
                value={
                  billingProfiles.some((bp) => bp.id === stsProfileId)
                    ? stsProfileId
                    : billingProfiles[0]?.id ?? ""
                }
                onChange={(e) => setStsProfileId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                {billingProfiles.map((bp) => (
                  <option key={bp.id} value={bp.id}>
                    {bp.businessName} ({bp.vatNumber})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipologia Spesa MEF *
              </label>
              <select
                value={stsTipoSpesa}
                onChange={(e) =>
                  setStsTipoSpesa(e.target.value as "SR" | "SP" | "IC" | "AA")
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="SR">SR — Visite specialistiche / Diagnostica / Ambulatorio</option>
                <option value="SP">SP — Altre prestazioni sanitarie / Medicina generale</option>
                <option value="IC">IC — Chirurgia e medicina estetica</option>
                <option value="AA">AA — Altre spese sanitarie</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data Emissione Dal
              </label>
              <input
                type="date"
                value={stsFromDate}
                onChange={(e) => setStsFromDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data Emissione Al
              </label>
              <input
                type="date"
                value={stsToDate}
                onChange={(e) => setStsToDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Codice Regione (opzionale — solo strutture autorizzate)
              </label>
              <input
                type="text"
                maxLength={3}
                value={stsCodiceRegione}
                onChange={(e) => setStsCodiceRegione(e.target.value)}
                placeholder="Es. 050 (Veneto)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Codice ASL (opzionale)
              </label>
              <input
                type="text"
                maxLength={3}
                value={stsCodiceAsl}
                onChange={(e) => setStsCodiceAsl(e.target.value)}
                placeholder="Es. 506"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Codice Struttura SSA (opzionale)
              </label>
              <input
                type="text"
                maxLength={10}
                value={stsCodiceSsa}
                onChange={(e) => setStsCodiceSsa(e.target.value)}
                placeholder="Codice autorizzazione STS"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleDirectSendToSts}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 text-xs transition disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>
                {loading ? "Trasmissione SOAP Sogei in corso..." : "Invia Direttamente a Sistema TS (Web Service)"}
              </span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => handleGenerateStsXml(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 text-xs transition disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>Scarica File XML</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => handleGenerateStsXml(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold px-4 py-2 text-xs transition disabled:opacity-50"
            >
              <FileCode2 className="w-4 h-4 text-blue-600" />
              <span>Visualizza Anteprima XML</span>
            </button>

            {invoices.some((i) => i.stsProtocolNumber?.startsWith("SIM-")) && (
              <button
                type="button"
                disabled={loading}
                onClick={handleResetSimulatedSts}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold px-3.5 py-2 text-xs transition disabled:opacity-50"
              >
                <span>Azzera Simulazione</span>
              </button>
            )}
          </div>

          {stsXmlPreview && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Anteprima Tracciato XML (730_precompilata.xsd):</span>
                <button
                  type="button"
                  onClick={() => setStsXmlPreview(null)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  Nascondi anteprima
                </button>
              </div>
              <pre className="rounded-xl bg-slate-900 text-emerald-300 p-4 text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed">
                {stsXmlPreview}
              </pre>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-3 rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-3 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* TAB 1: EMISSIONE E REGISTRO FATTURE */}
      {activeTab === "fatture" && (
        <div className="space-y-6">
          {billingProfiles.length === 0 ? (
            <div className="bg-white rounded-2xl border border-amber-300 p-8 text-center space-y-3">
              <Building2 className="w-8 h-8 text-amber-600 mx-auto" />
              <h2 className="text-lg font-bold text-slate-900">
                Configura prima almeno un Profilo Fiscale Emittente
              </h2>
              <p className="text-sm text-slate-600 max-w-lg mx-auto">
                Prima di emettere fatture devi inserire la Partita IVA e i dati fiscali del <strong>Poliambulatorio</strong> o di almeno un <strong>Medico collaboratore</strong>.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("profili")}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Configura Dati Fiscali ora</span>
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleIssueInvoice}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">
                  Emetti Nuova Fattura Sanitaria
                </h2>
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                  Numerazione Progressiva Automatica
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    1. Soggetto Emittente (Ambulatorio vs Medico) *
                  </label>
                  <select
                    required
                    value={activeProfileId}
                    onChange={(e) => setSelectedProfileId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                  >
                    {billingProfiles.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.type === "CLINIC"
                          ? `[POLIAMBULATORIO] ${bp.businessName} (P.IVA ${bp.vatNumber})`
                          : `[MEDICO] ${bp.businessName} (P.IVA ${bp.vatNumber})`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    2. Importa da Appuntamento in Agenda (opzionale)
                  </label>
                  <select
                    value={selectedAppointmentId}
                    onChange={(e) => handleSelectAppointment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Fattura libera (non collegata a visita) --</option>
                    {unbilledAppointments.map((apt) => (
                      <option key={apt.id} value={apt.id}>
                        {new Date(apt.startTime).toLocaleDateString("it-IT")}{" "}
                        {new Date(apt.startTime).toLocaleTimeString("it-IT", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        • {apt.patientName} ({apt.departmentName})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    3. Paziente Intestatario Fattura *
                  </label>
                  <select
                    required
                    value={activePatientId}
                    onChange={(e) => handleSelectPatient(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.lastName} {p.firstName} — CF: {p.fiscalCode}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    4. Modalità di Pagamento (Tracciabilità 730) *
                  </label>
                  <select
                    required
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {TRACEABLE_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  5. Descrizione Prestazione Sanitaria *
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Onorario / Imponibile (€) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={subtotalEuro}
                    onChange={(e) => setSubtotalEuro(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>

                <div className="space-y-2 pb-1">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isVatExempt}
                      onChange={(e) => setIsVatExempt(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>Esente IVA Art. 10 n. 18</span>
                  </label>

                  {isVatExempt && (
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyStampDuty}
                        onChange={(e) => setApplyStampDuty(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>Bollo € 2,00 (se &gt; € 77,47)</span>
                    </label>
                  )}
                </div>

                <div className="pb-1">
                  <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stsOpposed}
                      onChange={(e) => setStsOpposed(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-amber-600"
                    />
                    <span>
                      <strong>Opposizione Sistema TS</strong> (il paziente vieta l&apos;invio al 730)
                    </span>
                  </label>
                </div>

                <div className="text-right">
                  <p className="text-xs text-slate-500">
                    IVA: € {calculatedTotals.vat.toFixed(2)} • Bollo: €{" "}
                    {calculatedTotals.stamp.toFixed(2)}
                  </p>
                  <p className="text-xl font-bold text-slate-900">
                    Totale: € {calculatedTotals.total.toFixed(2)}
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-2.5 text-sm transition disabled:opacity-50"
              >
                <Receipt className="w-4 h-4" />
                <span>
                  {loading ? "Emissione in corso..." : "Emetti Fattura Sanitaria"}
                </span>
              </button>
            </form>
          )}

          {/* ELENCO FATTURE EMESSE */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Registro Fatture Emesse ({invoices.length})
              </h2>
            </div>

            {invoices.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Nessuna fattura sanitaria ancora emessa.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-4">Numero & Data</th>
                      <th className="py-3 px-4">Soggetto Emittente</th>
                      <th className="py-3 px-4">Paziente</th>
                      <th className="py-3 px-4">Prestazione</th>
                      <th className="py-3 px-4">Sistema TS</th>
                      <th className="py-3 px-4 text-right">Totale</th>
                      <th className="py-3 px-4 text-right">Documento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900 font-mono">
                            {inv.invoiceNumber}
                          </p>
                          <p className="text-slate-500">
                            {new Date(inv.issueDate).toLocaleDateString("it-IT")}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold mb-0.5 ${
                              inv.issuerType === "CLINIC"
                                ? "bg-purple-50 text-purple-700"
                                : "bg-blue-50 text-blue-700"
                            }`}
                          >
                            {inv.issuerType === "CLINIC" ? "AMBULATORIO" : "MEDICO"}
                          </span>
                          <p className="font-semibold text-slate-800">
                            {inv.issuerBusinessName}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900">
                            {inv.patientName}
                          </p>
                          <p className="font-mono text-slate-500">
                            {inv.patientFiscalCode}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs truncate text-slate-700">
                          {inv.description}
                        </td>
                        <td className="py-3.5 px-4">
                          {inv.stsStatus === "SENT" ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                <ShieldCheck className="w-3 h-3" />
                                Inviata STS
                              </span>
                              {inv.stsProtocolNumber && (
                                <p className="font-mono text-[10px] text-slate-600">
                                  Prot: {inv.stsProtocolNumber}
                                </p>
                              )}
                            </div>
                          ) : inv.stsStatus === "ERROR" ? (
                            <div className="space-y-0.5" title={inv.stsErrorMessage || ""}>
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                                Scartata STS
                              </span>
                              {inv.stsErrorMessage && (
                                <p className="text-[10px] text-red-600 max-w-[170px] truncate">
                                  {inv.stsErrorMessage}
                                </p>
                              )}
                            </div>
                          ) : inv.stsPatientOpposed ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              Opposizione (Invio Anonimo)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                              Da inviare a STS
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-slate-900 text-sm">
                          {formatEuro(inv.totalCents)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(inv)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold px-3 py-1.5 transition"
                          >
                            <Printer className="w-3.5 h-3.5 text-blue-600" />
                            <span>Stampa / PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PROFILI FISCALI (AMBULATORIO vs SINGOLO MEDICO) */}
      {activeTab === "profili" && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveBillingProfile}
            className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Configura Profilo Fiscale Emittente
            </h2>

            <div className="flex flex-wrap gap-3">
              {currentUserRole === "CLINIC_ADMIN" && (
                <button
                  type="button"
                  onClick={() => switchProfileFormType("CLINIC")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border transition ${
                    profileType === "CLINIC"
                      ? "border-purple-600 bg-purple-50 text-purple-900"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>Profilo Poliambulatorio (Struttura)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => switchProfileFormType("DOCTOR")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border transition ${
                  profileType === "DOCTOR"
                    ? "border-blue-600 bg-blue-50 text-blue-900"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <Stethoscope className="w-4 h-4" />
                <span>Profilo Singolo Medico (Libero Professionista)</span>
              </button>
            </div>

            {profileType === "DOCTOR" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Seleziona Medico Collaboratore *
                </label>
                <select
                  value={profileDoctorId}
                  onChange={(e) => loadDoctorProfileIntoForm(e.target.value)}
                  className="w-full sm:w-96 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.firstName} {d.lastName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Denominazione / Intestazione Fiscale *
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Es. Poliambulatorio San Marco S.r.l."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Partita IVA *
                </label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={vatNumber}
                  onChange={(e) => setVatNumber(e.target.value)}
                  placeholder="01234567890"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Codice Fiscale Emittente *
                </label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={fiscalCode}
                  onChange={(e) => setFiscalCode(e.target.value.toUpperCase())}
                  placeholder="01234567890"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Indirizzo Sede Legale / Studio *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Via Garibaldi 25"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Comune e Provincia *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Vigonza (PD)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CAP *
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={zipCode}
                  onChange={(e) => setZipCode(e.target.value)}
                  placeholder="35010"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  IBAN (per bonifici tracciabili)
                </label>
                <input
                  type="text"
                  value={iban}
                  onChange={(e) => setIban(e.target.value.toUpperCase())}
                  placeholder="IT60X0542811101000000123456"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prefisso Numerazione Fatture *
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                  placeholder="AMB o DR"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prossimo Numero Progressivo *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={nextInvoiceNumber}
                  onChange={(e) => setNextInvoiceNumber(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* CREDENZIALI TELEMATICHE SISTEMA TESSERA SANITARIA (SOGEI/MEF) */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Collegamento Telematico Diretto Sistema TS (Sogei / MEF)
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500">
                  Credenziali salvate con cifratura AES-256-GCM
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Canale Trasmissione
                  </label>
                  <select
                    value={profStsEnv}
                    onChange={(e) =>
                      setProfStsEnv(
                        e.target.value as "SIMULATION" | "TEST" | "PRODUCTION"
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="SIMULATION">Simulazione Locale (Senza Credenziali Sogei)</option>
                    <option value="TEST">Collaudo / Test Sogei (Credenziali Reali)</option>
                    <option value="PRODUCTION">Produzione Reale (730)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Codice Identificativo (Utente STS)
                  </label>
                  <input
                    type="text"
                    value={profStsUsername}
                    onChange={(e) => setProfStsUsername(e.target.value)}
                    placeholder="Lascia vuoto per non modificare"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password Sistema TS
                  </label>
                  <input
                    type="password"
                    value={profStsPassword}
                    onChange={(e) => setProfStsPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PINCODE Dispositivo
                  </label>
                  <input
                    type="password"
                    value={profStsPincode}
                    onChange={(e) => setProfStsPincode(e.target.value)}
                    placeholder="PIN 10 cifre"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Codice Regione (opzionale)
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={profStsRegione}
                    onChange={(e) => setProfStsRegione(e.target.value)}
                    placeholder="Es. 050"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Codice ASL (opzionale)
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={profStsAsl}
                    onChange={(e) => setProfStsAsl(e.target.value)}
                    placeholder="Es. 506"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Codice Struttura SSA (opzionale)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={profStsSsa}
                    onChange={(e) => setProfStsSsa(e.target.value)}
                    placeholder="Codice autorizzazione"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Certificato Pubblico MEF (SanitelCF.cer)
                  </label>
                  <input
                    type="file"
                    accept=".cer,.crt,.pem"
                    onChange={handleCertFileUpload}
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-sm transition disabled:opacity-50"
            >
              Salva Profilo Fiscale
            </button>
          </form>

          {/* Riepilogo profili attivi */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {billingProfiles.map((bp) => (
              <div
                key={bp.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2"
              >
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    bp.type === "CLINIC"
                      ? "bg-purple-50 text-purple-700"
                      : "bg-blue-50 text-blue-700"
                  }`}
                >
                  {bp.type === "CLINIC"
                    ? "Profilo Poliambulatorio"
                    : `Profilo Medico (${bp.doctorName})`}
                </span>
                <h3 className="font-bold text-base text-slate-900">
                  {bp.businessName}
                </h3>
                <p className="text-xs font-mono text-slate-600">
                  P.IVA: {bp.vatNumber} • CF: {bp.fiscalCode}
                </p>
                <p className="text-xs text-slate-500">
                  {bp.address}, {bp.zipCode} {bp.city}
                </p>
                <p className="text-xs text-slate-600 pt-1">
                  Prossima fattura:{" "}
                  <strong className="font-mono">
                    {bp.invoicePrefix}-{new Date().getFullYear()}-
                    {String(bp.nextInvoiceNumber).padStart(4, "0")}
                  </strong>
                </p>
                <div className="pt-1">
                  {bp.stsConfigured ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <ShieldCheck className="w-3 h-3" />
                      {bp.stsEnvironment === "SIMULATION" ? "Modalità Simulazione Locale Attiva" : bp.stsEnvironment === "PRODUCTION" ? "Web Service STS Attivo (Produzione)" : "Web Service STS Attivo (Collaudo)"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                      Credenziali STS non ancora configurate
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODALE ANTEPRIMA & STAMPA FATTURA SANITARIA DI CORTESIA */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-8 space-y-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Copia di Cortesia • Esclusa da SdI (Art. 10-bis DL 119/2018)
                </p>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                  Fattura Sanitaria N. {previewInvoice.invoiceNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-6 text-xs">
              <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 space-y-1">
                <p className="font-bold text-slate-500 uppercase">Soggetto Emittente</p>
                <p className="font-bold text-sm text-slate-900">
                  {previewInvoice.issuerBusinessName}
                </p>
                <p>{previewInvoice.issuerFullAddress}</p>
                <p className="font-mono">P.IVA: {previewInvoice.issuerVatNumber}</p>
                <p className="font-mono">CF: {previewInvoice.issuerFiscalCode}</p>
                {previewInvoice.issuerIban && (
                  <p className="font-mono pt-1">IBAN: {previewInvoice.issuerIban}</p>
                )}
              </div>

              <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 space-y-1">
                <p className="font-bold text-slate-500 uppercase">Intestatario / Paziente</p>
                <p className="font-bold text-sm text-slate-900">
                  {previewInvoice.patientName}
                </p>
                <p className="font-mono">CF: {previewInvoice.patientFiscalCode}</p>
                {previewInvoice.patientAddress && (
                  <p>{previewInvoice.patientAddress}</p>
                )}
                <p className="pt-1">
                  Data emissione:{" "}
                  <strong>
                    {new Date(previewInvoice.issueDate).toLocaleDateString("it-IT")}
                  </strong>
                </p>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="p-3">Descrizione Prestazione</th>
                    <th className="p-3 text-right">Importo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="p-3">{previewInvoice.description}</td>
                    <td className="p-3 text-right font-semibold">
                      {formatEuro(previewInvoice.subtotalCents)}
                    </td>
                  </tr>
                  {previewInvoice.vatAmountCents > 0 && (
                    <tr>
                      <td className="p-3">IVA 22%</td>
                      <td className="p-3 text-right">
                        {formatEuro(previewInvoice.vatAmountCents)}
                      </td>
                    </tr>
                  )}
                  {previewInvoice.stampDutyCents > 0 && (
                    <tr>
                      <td className="p-3">
                        Imposta di bollo assolta in modo virtuale (DPR 642/1972)
                      </td>
                      <td className="p-3 text-right">
                        {formatEuro(previewInvoice.stampDutyCents)}
                      </td>
                    </tr>
                  )}
                  <tr className="bg-slate-50 font-bold text-sm">
                    <td className="p-3">TOTALE DOCUMENTO</td>
                    <td className="p-3 text-right">
                      {formatEuro(previewInvoice.totalCents)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="text-[11px] text-slate-600 space-y-1 bg-slate-50 p-4 rounded-xl border border-slate-200">
              {previewInvoice.vatExemptionClause && (
                <p>• {previewInvoice.vatExemptionClause}.</p>
              )}
              <p>
                • Modalità di pagamento: <strong>{previewInvoice.paymentMethod}</strong>.
              </p>
              <p>
                • Sistema Tessera Sanitaria:{" "}
                {previewInvoice.stsPatientOpposed
                  ? "Il paziente ha esercitato opposizione alla trasmissione dei dati al Sistema TS (DM 31/07/2015)."
                  : "Spesa sanitaria trasmessa al Sistema TS ai fini della dichiarazione precompilata."}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Chiudi
              </button>
              <button
                type="button"
                onClick={() => handleOpenA4Tab(previewInvoice)}
                className="inline-flex items-center gap-2 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold px-4 py-2 text-xs"
              >
                <Download className="w-4 h-4" />
                <span>Apri Foglio A4</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintInvoice(previewInvoice)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>Stampa / Salva PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
