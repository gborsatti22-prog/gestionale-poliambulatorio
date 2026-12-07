"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Building2,
  LockKeyhole,
  QrCode,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type Mode = "login" | "register" | "2fa";

export default function AuthPortal() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stato Login
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Stato Registrazione Poliambulatorio
  const [clinicName, setClinicName] = useState("");
  const [clinicEmail, setClinicEmail] = useState("");
  const [clinicPhone, setClinicPhone] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  // Stato 2FA
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [manualSecret, setManualSecret] = useState<string | null>(null);
  const [activeClinicName, setActiveClinicName] = useState<string>("");
  const [otpCode, setOtpCode] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore di accesso");
        return;
      }
      setActiveClinicName(data.clinicName || "");
      if (data.requires2FASetup) {
        setQrCodeDataUrl(data.qrCodeDataUrl);
        setManualSecret(data.manualSecret);
      } else {
        setQrCodeDataUrl(null);
        setManualSecret(null);
      }
      setOtpCode("");
      setMode("2fa");
    } catch {
      setError("Impossibile contattare il server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicName,
          clinicEmail,
          clinicPhone,
          firstName,
          lastName,
          email,
          password,
          privacyAccepted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore durante la registrazione");
        return;
      }
      setActiveClinicName(data.clinicName || clinicName);
      setQrCodeDataUrl(data.qrCodeDataUrl);
      setManualSecret(data.manualSecret);
      setOtpCode("");
      setMode("2fa");
    } catch {
      setError("Impossibile contattare il server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify2FA(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Codice non valido");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Impossibile verificare il codice 2FA.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex">
      {/* Colonna sinistra informativa / Sicurezza & Normativa */}
      <div className="hidden lg:flex lg:w-5/12 bg-slate-900 text-white p-12 flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 text-blue-400 font-semibold text-sm uppercase tracking-wider">
            <ShieldCheck className="w-5 h-5" />
            <span>Piattaforma Sanitaria Certificata GDPR</span>
          </div>
          <h1 className="mt-6 text-3xl font-bold leading-tight">
            Gestionale Clinico & Amministrativo per Poliambulatori
          </h1>
          <p className="mt-4 text-slate-300 text-sm leading-relaxed">
            Architettura progettata per la massima tutela dei dati sanitari (Art. 9 e 32 GDPR),
            gestione multi-reparto con sovrapposizione macchinari e fatturazione sanitaria duale.
          </p>

          <div className="mt-10 space-y-5">
            <div className="flex items-start gap-3.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm">Autenticazione a Due Fattori (2FA)</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Accesso protetto da token TOTP obbligatorio per ogni operatore della struttura.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm">Crittografia AES-256 & Audit Log</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cartelle cliniche cifrate e registro immutabile degli accessi conforme al Garante Privacy.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm">Conformità Fiscale & Sistema TS</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Fatturazione separata Ambulatorio/Medico, esenzione IVA Art. 10 e blocco SdI privati.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-6 text-xs text-slate-400 flex items-center justify-between">
          <span>Server Database: EU-Central (Francoforte)</span>
          <span>TLS 1.3 / AES-256-GCM</span>
        </div>
      </div>

      {/* Colonna destra operativa */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-xl bg-white rounded-2xl shadow-sm border border-slate-200 p-8 sm:p-10">
          {mode !== "2fa" && (
            <div className="flex rounded-xl bg-slate-100 p-1 mb-8">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode("login");
                }}
                className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition ${
                  mode === "login"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Accedi al Poliambulatorio
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode("register");
                }}
                className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition ${
                  mode === "register"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Registra Nuova Struttura
              </button>
            </div>
          )}

          {error && (
            <div className="mb-6 flex items-start gap-3 rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Accesso Operatore</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Inserisci le tue credenziali. Ti verrà poi richiesto il codice 2FA.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email professionale
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="medico@poliambulatorio.it"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 text-sm transition disabled:opacity-50"
              >
                <LockKeyhole className="w-4 h-4" />
                <span>{loading ? "Verifica in corso..." : "Continua verso verifica 2FA"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === "register" && (
            <form onSubmit={handleRegister} className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  Registrazione Poliambulatorio
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Crea lo spazio riservato della struttura e attiva subito la protezione 2FA.
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>1. Dati della Struttura Sanitaria</span>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Denominazione Poliambulatorio *
                  </label>
                  <input
                    type="text"
                    required
                    value={clinicName}
                    onChange={(e) => setClinicName(e.target.value)}
                    placeholder="Es. Poliambulatorio San Marco S.r.l."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Email Struttura *
                    </label>
                    <input
                      type="email"
                      required
                      value={clinicEmail}
                      onChange={(e) => setClinicEmail(e.target.value)}
                      placeholder="info@clinica.it"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Telefono Segreteria
                    </label>
                    <input
                      type="tel"
                      value={clinicPhone}
                      onChange={(e) => setClinicPhone(e.target.value)}
                      placeholder="049 1234567"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>2. Amministratore / Direttore Sanitario</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Nome *
                    </label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Marco"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Cognome *
                    </label>
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Rossi"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Email personale di accesso *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="dott.rossi@clinica.it"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Password (minimo 10 caratteri) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={10}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Scegli una password sicura"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>
                  Dichiaro di aver preso visione dell&apos;Informativa Privacy (Art. 13 GDPR) e
                  accetto l&apos;Atto di Nomina a Responsabile del Trattamento (DPA Art. 28 GDPR).
                </span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 text-sm transition disabled:opacity-50"
              >
                <span>
                  {loading ? "Creazione struttura..." : "Registra e Configura 2FA"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === "2fa" && (
            <form onSubmit={handleVerify2FA} className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 text-blue-700 px-3 py-1 text-xs font-semibold mb-3">
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Verifica a Due Fattori Obbligatoria</span>
                </div>
                <h2 className="text-2xl font-bold text-slate-900">
                  {qrCodeDataUrl ? "Configura l'App Authenticator" : "Inserisci il Codice 2FA"}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Struttura: <strong className="text-slate-800">{activeClinicName}</strong>
                </p>
              </div>

              {qrCodeDataUrl && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 flex flex-col sm:flex-row items-center gap-5">
                  <img
                    src={qrCodeDataUrl}
                    alt="QR Code 2FA"
                    className="w-40 h-40 rounded-lg border border-slate-200 bg-white p-2 shrink-0"
                  />
                  <div className="text-xs text-slate-600 space-y-2">
                    <p className="font-semibold text-slate-800 text-sm">
                      1. Inquadra il QR Code
                    </p>
                    <p>
                      Apri <strong>Google Authenticator</strong>, <strong>Microsoft Authenticator</strong> o{" "}
                      <strong>Password Apple</strong> sul tuo smartphone e scansiona il codice.
                    </p>
                    {manualSecret && (
                      <div className="pt-1">
                        <span className="text-slate-500 block">Oppure inserisci la chiave manuale:</span>
                        <code className="mt-1 inline-block rounded bg-slate-200 px-2 py-1 font-mono text-xs text-slate-900 select-all">
                          {manualSecret}
                        </code>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  2. Inserisci il codice temporaneo a 6 cifre
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  required
                  autoFocus
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className="w-full text-center tracking-[0.5em] font-mono text-2xl font-bold rounded-xl border border-slate-300 px-4 py-3 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading || otpCode.length !== 6}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 text-sm transition disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {loading ? "Verifica codice..." : "Conferma 2FA ed Entra nel Gestionale"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode("login");
                }}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-800"
              >
                Torna alla schermata di accesso
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
