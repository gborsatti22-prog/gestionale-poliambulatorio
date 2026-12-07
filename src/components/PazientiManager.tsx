"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  Search,
  ShieldCheck,
  ShieldAlert,
  Lock,
  FileText,
  Calendar,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Save,
  Plus,
  X,
} from "lucide-react";

interface ConsentItem {
  id: string;
  consentType: string;
  granted: boolean;
  grantedAt: string;
  revokedAt: string | null;
}

interface AppointmentSummary {
  id: string;
  startTime: string;
  status: string;
  departmentName: string;
  departmentColor: string;
  professionalName: string;
  serviceName: string | null;
}

interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  description: string;
  totalCents: number;
  issuerName: string;
  stsPatientOpposed: boolean;
}

export interface PatientItem {
  id: string;
  firstName: string;
  lastName: string;
  fiscalCode: string;
  birthDate: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  createdAt: string;
  consents: ConsentItem[];
  appointments: AppointmentSummary[];
  invoices: InvoiceSummary[];
}

interface DecryptedClinicalNote {
  id: string;
  createdAt: string;
  authorName: string;
  title: string;
  anamnesi: string;
  esameObiettivo: string;
  diagnosi: string;
  terapia: string;
}

interface Props {
  patients: PatientItem[];
  currentUserRole: "CLINIC_ADMIN" | "DOCTOR" | "STAFF";
}

export default function PazientiManager({ patients, currentUserRole }: Props) {
  const router = useRouter();
  const canReadClinical =
    currentUserRole === "DOCTOR" || currentUserRole === "CLINIC_ADMIN";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    patients[0]?.id ?? null
  );
  const [activeTab, setActiveTab] = useState<"anagrafica" | "clinica" | "storico">(
    "anagrafica"
  );

  const [showNewForm, setShowNewForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Stato nuovo paziente
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [fiscalCode, setFiscalCode] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [privacyHealthConsent, setPrivacyHealthConsent] = useState(true);
  const [stsTransmissionAllowed, setStsTransmissionAllowed] = useState(true);

  // Stato modifica anagrafica paziente selezionato
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editAddress, setEditAddress] = useState("");

  // Stato cartella clinica cifrata
  const [clinicalRecords, setClinicalRecords] = useState<DecryptedClinicalNote[]>([]);
  const [loadingClinical, setLoadingClinical] = useState(false);
  const [clinicalError, setClinicalError] = useState<string | null>(null);

  const [noteTitle, setNoteTitle] = useState("");
  const [noteAnamnesi, setNoteAnamnesi] = useState("");
  const [noteEsame, setNoteEsame] = useState("");
  const [noteDiagnosi, setNoteDiagnosi] = useState("");
  const [noteTerapia, setNoteTerapia] = useState("");

  const filteredPatients = patients.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.firstName.toLowerCase().includes(q) ||
      p.lastName.toLowerCase().includes(q) ||
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) ||
      p.fiscalCode.toLowerCase().includes(q)
    );
  });

  const selectedPatient =
    patients.find((p) => p.id === selectedPatientId) ?? null;

  useEffect(() => {
    if (selectedPatient) {
      setEditPhone(selectedPatient.phone || "");
      setEditEmail(selectedPatient.email || "");
      setEditAddress(selectedPatient.address || "");
    }
  }, [selectedPatient]);

  const loadClinicalRecords = useCallback(
    async (patientId: string) => {
      if (!canReadClinical) return;
      setLoadingClinical(true);
      setClinicalError(null);
      try {
        const res = await fetch(
          `/api/clinical-records?patientUuid=${encodeURIComponent(patientId)}`
        );
        const data = await res.json();
        if (!res.ok) {
          setClinicalError(data.error || "Errore nella decifratura cartella");
          setClinicalRecords([]);
          return;
        }
        setClinicalRecords(data.records || []);
      } catch {
        setClinicalError("Impossibile caricare i referti cifrati.");
      } finally {
        setLoadingClinical(false);
      }
    },
    [canReadClinical]
  );

  useEffect(() => {
    if (selectedPatient && activeTab === "clinica" && canReadClinical) {
      loadClinicalRecords(selectedPatient.id);
    }
  }, [selectedPatient, activeTab, canReadClinical, loadClinicalRecords]);

  async function handleCreatePatient(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          fiscalCode,
          birthDate,
          phone,
          email,
          address,
          privacyHealthConsent,
          stsTransmissionAllowed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore durante la registrazione del paziente");
        return;
      }
      setFirstName("");
      setLastName("");
      setFiscalCode("");
      setBirthDate("");
      setPhone("");
      setEmail("");
      setAddress("");
      setShowNewForm(false);
      setSelectedPatientId(data.patientId);
      setSuccess("Paziente registrato con consensi GDPR salvati e tracciati.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdateContact(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPatient) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/patients", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: selectedPatient.id,
          phone: editPhone,
          email: editEmail,
          address: editAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore aggiornamento anagrafica");
        return;
      }
      setSuccess("Recapiti anagrafici aggiornati.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleConsent(
    consentType: "PRIVACY_HEALTH_DATA" | "STS_TRANSMISSION",
    nextGranted: boolean
  ) {
    if (!selectedPatient) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/patients", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: selectedPatient.id,
          toggleConsentType: consentType,
          toggleConsentGranted: nextGranted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore aggiornamento consenso");
        return;
      }
      setSuccess("Stato consenso aggiornato e registrato nell'Audit Log.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateClinicalNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPatient) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/clinical-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientUuid: selectedPatient.id,
          title: noteTitle,
          anamnesi: noteAnamnesi,
          esameObiettivo: noteEsame,
          diagnosi: noteDiagnosi,
          terapia: noteTerapia,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore salvataggio referto");
        return;
      }
      setNoteTitle("");
      setNoteAnamnesi("");
      setNoteEsame("");
      setNoteDiagnosi("");
      setNoteTerapia("");
      setSuccess("Referto cifrato con AES-256-GCM e salvato nella cartella clinica.");
      await loadClinicalRecords(selectedPatient.id);
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  function getConsentStatus(patient: PatientItem, type: string): boolean {
    const found = patient.consents.find((c) => c.consentType === type);
    return found ? found.granted : false;
  }

  function formatEuro(cents: number) {
    return (cents / 100).toLocaleString("it-IT", {
      style: "currency",
      currency: "EUR",
    });
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Storico Pazienti & Cartelle Cliniche Cifrate
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Separazione anagrafica/dati sanitari (Art. 9 GDPR), consensi Sistema TS e cifratura AES-256.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setSuccess(null);
            setShowNewForm((prev) => !prev);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 text-sm transition"
        >
          {showNewForm ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
          <span>{showNewForm ? "Chiudi Modulo" : "Registra Nuovo Paziente"}</span>
        </button>
      </div>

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

      {/* MODULO REGISTRAZIONE NUOVO PAZIENTE GDPR */}
      {showNewForm && (
        <form
          onSubmit={handleCreatePatient}
          className="bg-white rounded-2xl border border-blue-200 p-6 space-y-5 shadow-xs"
        >
          <h2 className="text-lg font-bold text-slate-900">
            Nuova Scheda Paziente & Raccolta Consensi GDPR
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome *
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Giulia"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cognome *
              </label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Verdi"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Codice Fiscale *
              </label>
              <input
                type="text"
                required
                maxLength={16}
                value={fiscalCode}
                onChange={(e) => setFiscalCode(e.target.value.toUpperCase())}
                placeholder="VRDGLI85M41F205X"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data di Nascita
              </label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Telefono / Cellulare
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+39 333 1234567"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email (per invio copia fattura cortesia)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="paziente@email.it"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Indirizzo di Residenza (per fattura)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Via Roma 10, 35010 Vigonza (PD)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <label className="flex items-start gap-3 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={privacyHealthConsent}
                onChange={(e) => setPrivacyHealthConsent(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>
                <strong>Consenso Trattamento Dati Sanitari (Art. 9 GDPR) [Obbligatorio]:</strong>{" "}
                Il paziente ha firmato l&apos;informativa privacy per la diagnosi, cura e tenuta della cartella clinica.
              </span>
            </label>

            <label className="flex items-start gap-3 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={stsTransmissionAllowed}
                onChange={(e) => setStsTransmissionAllowed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>
                <strong>Invio Spese al Sistema Tessera Sanitaria (730 precompilato):</strong>{" "}
                Se deselezionato, il sistema registrerà l&apos;opposizione del paziente (DM 31/07/2015) in fattura.
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-sm transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>Salva Anagrafica e Consensi</span>
          </button>
        </form>
      )}

      {/* AREA PRINCIPALE SPLIT-VIEW DESKTOP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Colonna sinistra: Elenco e ricerca */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca per cognome, nome o CF..."
              className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="text-xs font-semibold text-slate-500 px-1">
            Pazienti registrati: {filteredPatients.length}
          </div>

          {filteredPatients.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">
              Nessun paziente trovato.
            </p>
          ) : (
            <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
              {filteredPatients.map((patient) => {
                const isSelected = patient.id === selectedPatientId;
                const healthOk = getConsentStatus(patient, "PRIVACY_HEALTH_DATA");
                return (
                  <button
                    key={patient.id}
                    type="button"
                    onClick={() => {
                      setSelectedPatientId(patient.id);
                      setError(null);
                      setSuccess(null);
                    }}
                    className={`w-full text-left rounded-xl border p-3.5 transition ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-sm text-slate-900">
                        {patient.lastName} {patient.firstName}
                      </p>
                      {healthOk ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs font-mono text-slate-500 mt-1">
                      {patient.fiscalCode}
                    </p>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-500">
                      <span>{patient.appointments.length} visite</span>
                      <span>•</span>
                      <span>{patient.invoices.length} fatture</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Colonna destra: Dossier Paziente */}
        <div className="lg:col-span-8">
          {!selectedPatient ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
              Seleziona un paziente dall&apos;elenco a sinistra oppure registra una nuova scheda.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              {/* Header Paziente */}
              <div className="p-6 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {selectedPatient.firstName} {selectedPatient.lastName}
                  </h2>
                  <p className="text-xs font-mono text-slate-600 mt-1">
                    CF: {selectedPatient.fiscalCode}
                    {selectedPatient.birthDate
                      ? ` • Nato il ${new Date(
                          selectedPatient.birthDate
                        ).toLocaleDateString("it-IT")}`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {getConsentStatus(selectedPatient, "PRIVACY_HEALTH_DATA") ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Consenso GDPR Attivo
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-3 py-1 text-xs font-semibold text-red-800">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Consenso GDPR Revocato
                    </span>
                  )}
                </div>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-slate-200 px-6 bg-white">
                <button
                  type="button"
                  onClick={() => setActiveTab("anagrafica")}
                  className={`py-3.5 px-4 text-sm font-semibold border-b-2 transition ${
                    activeTab === "anagrafica"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Anagrafica & Consensi
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("clinica")}
                  className={`py-3.5 px-4 text-sm font-semibold border-b-2 transition inline-flex items-center gap-1.5 ${
                    activeTab === "clinica"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Cartella Clinica (AES-256)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("storico")}
                  className={`py-3.5 px-4 text-sm font-semibold border-b-2 transition ${
                    activeTab === "storico"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Visite & Fatture ({selectedPatient.appointments.length + selectedPatient.invoices.length})
                </button>
              </div>

              {/* TAB 1: ANAGRAFICA E CONSENSI */}
              {activeTab === "anagrafica" && (
                <div className="p-6 space-y-6">
                  <form onSubmit={handleUpdateContact} className="space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Recapiti e Dati Fiscali
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Telefono
                        </label>
                        <input
                          type="tel"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email
                        </label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Indirizzo di Residenza
                      </label>
                      <input
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold px-4 py-2 text-xs transition"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Aggiorna Recapiti</span>
                    </button>
                  </form>

                  <div className="border-t border-slate-200 pt-5 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">
                      Registro Consensi GDPR & Sistema Tessera Sanitaria
                    </h3>

                    <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
                      <div>
                        <p className="font-semibold text-sm text-slate-900">
                          Consenso Trattamento Dati Sanitari (Art. 9 GDPR)
                        </p>
                        <p className="text-xs text-slate-500">
                          Necessario per aprire o aggiornare la cartella clinica.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          handleToggleConsent(
                            "PRIVACY_HEALTH_DATA",
                            !getConsentStatus(selectedPatient, "PRIVACY_HEALTH_DATA")
                          )
                        }
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                          getConsentStatus(selectedPatient, "PRIVACY_HEALTH_DATA")
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-red-200 bg-red-50 text-red-700"
                        }`}
                      >
                        {getConsentStatus(selectedPatient, "PRIVACY_HEALTH_DATA")
                          ? "Concesso (Clicca per revocare)"
                          : "Revocato (Clicca per ripristinare)"}
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
                      <div>
                        <p className="font-semibold text-sm text-slate-900">
                          Trasmissione Spese al Sistema Tessera Sanitaria (730)
                        </p>
                        <p className="text-xs text-slate-500">
                          Diritto di opposizione del paziente (DM 31/07/2015).
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          handleToggleConsent(
                            "STS_TRANSMISSION",
                            !getConsentStatus(selectedPatient, "STS_TRANSMISSION")
                          )
                        }
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                          getConsentStatus(selectedPatient, "STS_TRANSMISSION")
                            ? "border-blue-200 bg-blue-50 text-blue-700"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {getConsentStatus(selectedPatient, "STS_TRANSMISSION")
                          ? "Invio Consentito"
                          : "Opposizione Esercitata (NO Invio STS)"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CARTELLA CLINICA CIFRATA AES-256 */}
              {activeTab === "clinica" && (
                <div className="p-6 space-y-6">
                  {!canReadClinical ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-6 text-center space-y-2">
                      <Lock className="w-8 h-8 text-amber-600 mx-auto" />
                      <h3 className="font-bold text-base text-amber-900">
                        Accesso Riservato al Personale Sanitario (Art. 9 GDPR)
                      </h3>
                      <p className="text-xs text-amber-800 max-w-md mx-auto">
                        Il tuo account ha ruolo <strong>Segreteria (STAFF)</strong>. Per legge i dati clinici sono cifrati e accessibili esclusivamente ai medici e al direttore sanitario.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Form inserimento nuovo referto clinico */}
                      <form
                        onSubmit={handleCreateClinicalNote}
                        className="rounded-xl bg-slate-50 border border-slate-200 p-5 space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <FileText className="w-4 h-4 text-blue-600" />
                            <span>Nuovo Referto / Diario Clinico (Cifratura AES-256)</span>
                          </h3>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Oggetto / Prestazione Eseguita *
                          </label>
                          <input
                            type="text"
                            required
                            value={noteTitle}
                            onChange={(e) => setNoteTitle(e.target.value)}
                            placeholder="Es. Visita Cardiologica + ECG di controllo"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Anamnesi
                            </label>
                            <textarea
                              rows={2}
                              value={noteAnamnesi}
                              onChange={(e) => setNoteAnamnesi(e.target.value)}
                              placeholder="Sintomatologia riferita, allergie, terapia in atto..."
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Esame Obiettivo / Parametri
                            </label>
                            <textarea
                              rows={2}
                              value={noteEsame}
                              onChange={(e) => setNoteEsame(e.target.value)}
                              placeholder="PA, FC, obiettività clinica..."
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Valutazione / Diagnosi *
                            </label>
                            <textarea
                              rows={2}
                              required
                              value={noteDiagnosi}
                              onChange={(e) => setNoteDiagnosi(e.target.value)}
                              placeholder="Conclusioni diagnostiche..."
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Terapia / Prescrizioni / Follow-up
                            </label>
                            <textarea
                              rows={2}
                              value={noteTerapia}
                              onChange={(e) => setNoteTerapia(e.target.value)}
                              placeholder="Indicazioni terapeutiche e controlli..."
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 text-xs transition disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Cifra e Salva in Cartella Clinica</span>
                        </button>
                      </form>

                      {/* Elenco referti decifrati */}
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-slate-900">
                          Referti Storici Decifrati ({clinicalRecords.length})
                        </h3>

                        {loadingClinical ? (
                          <p className="text-xs text-slate-500">
                            Decifratura referti AES-256 in corso...
                          </p>
                        ) : clinicalError ? (
                          <p className="text-xs text-red-600">{clinicalError}</p>
                        ) : clinicalRecords.length === 0 ? (
                          <p className="text-xs text-slate-500 italic">
                            Nessun referto clinico ancora registrato per questo paziente.
                          </p>
                        ) : (
                          clinicalRecords.map((rec) => (
                            <div
                              key={rec.id}
                              className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-white"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                <h4 className="font-bold text-sm text-slate-900">
                                  {rec.title}
                                </h4>
                                <span className="text-xs text-slate-500">
                                  {new Date(rec.createdAt).toLocaleString("it-IT")} •{" "}
                                  <strong>{rec.authorName}</strong>
                                </span>
                              </div>
                              {rec.anamnesi && (
                                <p className="text-xs text-slate-700">
                                  <strong>Anamnesi:</strong> {rec.anamnesi}
                                </p>
                              )}
                              {rec.esameObiettivo && (
                                <p className="text-xs text-slate-700">
                                  <strong>Esame Obiettivo:</strong> {rec.esameObiettivo}
                                </p>
                              )}
                              <p className="text-xs text-slate-900">
                                <strong>Diagnosi:</strong> {rec.diagnosi}
                              </p>
                              {rec.terapia && (
                                <p className="text-xs text-slate-700">
                                  <strong>Terapia:</strong> {rec.terapia}
                                </p>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: STORICO APPUNTAMENTI E FATTURE */}
              {activeTab === "storico" && (
                <div className="p-6 space-y-6">
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-blue-600" />
                      <span>Appuntamenti & Prestazioni ({selectedPatient.appointments.length})</span>
                    </h3>
                    {selectedPatient.appointments.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Nessun appuntamento registrato.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {selectedPatient.appointments.map((apt) => (
                          <div
                            key={apt.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                          >
                            <div>
                              <span
                                className="inline-block w-2 h-2 rounded-full mr-2"
                                style={{ backgroundColor: apt.departmentColor }}
                              />
                              <strong>{apt.departmentName}</strong> •{" "}
                              {apt.serviceName || "Visita"} con {apt.professionalName}
                            </div>
                            <div className="text-slate-600">
                              {new Date(apt.startTime).toLocaleString("it-IT")} ({apt.status})
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 border-t border-slate-200 pt-5">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-emerald-600" />
                      <span>Fatture Sanitarie Emesse ({selectedPatient.invoices.length})</span>
                    </h3>
                    {selectedPatient.invoices.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Nessuna fattura emessa per questo paziente.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {selectedPatient.invoices.map((inv) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                          >
                            <div>
                              <strong>N. {inv.invoiceNumber}</strong> ({inv.issuerName}) —{" "}
                              {inv.description}
                            </div>
                            <div className="font-semibold text-slate-900">
                              {formatEuro(inv.totalCents)} •{" "}
                              {new Date(inv.issueDate).toLocaleDateString("it-IT")}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
