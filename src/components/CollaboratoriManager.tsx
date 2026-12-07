"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FolderPlus,
  UserPlus,
  Euro,
  Trash2,
  Shield,
  Stethoscope,
  UserCog,
  Plus,
  AlertCircle,
  CheckCircle2,
  Pencil,
  Save,
  X,
  RotateCcw,
  UserX,
} from "lucide-react";

interface DepartmentItem {
  id: string;
  name: string;
  color: string;
  _count: {
    members: number;
    machines: number;
  };
}

interface ServiceRateItem {
  id: string;
  serviceName: string;
  hourlyRateCents: number;
  defaultMinutes: number;
  isVatExempt: boolean;
}

interface StaffItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "CLINIC_ADMIN" | "DOCTOR" | "STAFF";
  totpEnabled: boolean;
  departments: {
    department: {
      id: string;
      name: string;
      color: string;
    };
  }[];
  serviceRates: ServiceRateItem[];
}

interface Props {
  departments: DepartmentItem[];
  staff: StaffItem[];
  currentUserRole: "CLINIC_ADMIN" | "DOCTOR" | "STAFF";
  currentUserId: string;
}

const PRESET_COLORS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#dc2626",
  "#0891b2",
];

export default function CollaboratoriManager({
  departments,
  staff,
  currentUserRole,
  currentUserId,
}: Props) {
  const router = useRouter();
  const isAdmin = currentUserRole === "CLINIC_ADMIN";

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Form nuovo reparto
  const [deptName, setDeptName] = useState("");
  const [deptColor, setDeptColor] = useState(PRESET_COLORS[0]);

  // Form nuovo collaboratore
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"DOCTOR" | "STAFF" | "CLINIC_ADMIN">("DOCTOR");
  const [selectedDeptIds, setSelectedDeptIds] = useState<string[]>([]);
  const [initialServiceName, setInitialServiceName] = useState("Visita Specialistica");
  const [initialHourlyRate, setInitialHourlyRate] = useState("120");
  const [initialMinutes, setInitialMinutes] = useState("30");
  const [initialVatExempt, setInitialVatExempt] = useState(true);

  // Stato modifica collaboratore esistente
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<"DOCTOR" | "STAFF" | "CLINIC_ADMIN">("DOCTOR");
  const [editDeptIds, setEditDeptIds] = useState<string[]>([]);
  const [editNewPassword, setEditNewPassword] = useState("");
  const [editReset2FA, setEditReset2FA] = useState(false);

  // Stato aggiunta parcella rapida su singolo collaboratore
  const [rateDrafts, setRateDrafts] = useState<
    Record<string, { name: string; hourly: string; minutes: string; vatExempt: boolean }>
  >({});

  function toggleDepartment(id: string) {
    setSelectedDeptIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleEditDepartment(id: string) {
    setEditDeptIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function startEditingMember(member: StaffItem) {
    setError(null);
    setSuccess(null);
    setEditingUserId(member.id);
    setEditFirstName(member.firstName);
    setEditLastName(member.lastName);
    setEditEmail(member.email);
    setEditRole(member.role);
    setEditDeptIds(member.departments.map((d) => d.department.id));
    setEditNewPassword("");
    setEditReset2FA(false);
  }

  function cancelEditingMember() {
    setEditingUserId(null);
    setEditNewPassword("");
    setEditReset2FA(false);
  }

  async function handleSaveEditedMember(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUserId) return;

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editingUserId,
          firstName: editFirstName,
          lastName: editLastName,
          email: editEmail,
          role: editRole,
          departmentIds: editDeptIds,
          newPassword: editNewPassword.trim() || undefined,
          reset2FA: editReset2FA,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore durante l'aggiornamento del profilo");
        return;
      }
      setEditingUserId(null);
      setEditNewPassword("");
      setEditReset2FA(false);
      setSuccess("Profilo collaboratore aggiornato e registrato nell'Audit Log.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDeactivateMember(member: StaffItem) {
    const confirmed = window.confirm(
      `Vuoi disattivare l'accesso di ${member.firstName} ${member.lastName}? I dati clinici e le fatture storiche resteranno conservati.`
    );
    if (!confirmed) return;

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: member.id,
          firstName: member.firstName,
          lastName: member.lastName,
          email: member.email,
          role: member.role,
          departmentIds: member.departments.map((d) => d.department.id),
          isActive: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Impossibile disattivare il collaboratore");
        return;
      }
      if (editingUserId === member.id) {
        setEditingUserId(null);
      }
      setSuccess(`Account di ${member.firstName} ${member.lastName} disattivato.`);
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateDepartment(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: deptName, color: deptColor }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore nella creazione del reparto");
        return;
      }
      setDeptName("");
      setSuccess("Reparto creato e registrato nell'Audit Log.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const hourlyNum = parseFloat(initialHourlyRate.replace(",", "."));
      const minutesNum = parseInt(initialMinutes, 10);

      const res = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          password,
          role,
          departmentIds: selectedDeptIds,
          initialServiceName: role === "DOCTOR" ? initialServiceName : undefined,
          initialHourlyRateEuro:
            role === "DOCTOR" && !isNaN(hourlyNum) ? hourlyNum : undefined,
          initialDefaultMinutes:
            role === "DOCTOR" && !isNaN(minutesNum) ? minutesNum : undefined,
          initialIsVatExempt: initialVatExempt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore nella creazione del collaboratore");
        return;
      }
      setFirstName("");
      setLastName("");
      setEmail("");
      setPassword("");
      setSelectedDeptIds([]);
      setSuccess(
        "Collaboratore registrato. Al primo accesso configurerà la propria 2FA."
      );
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleAddRate(userId: string) {
    const draft = rateDrafts[userId] || {
      name: "",
      hourly: "100",
      minutes: "30",
      vatExempt: true,
    };
    if (!draft.name.trim()) {
      setError("Inserisci il nome della prestazione prima di salvare la parcella.");
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/service-rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          serviceName: draft.name,
          hourlyRateEuro: parseFloat(draft.hourly.replace(",", ".")) || 0,
          defaultMinutes: parseInt(draft.minutes, 10) || 30,
          isVatExempt: draft.vatExempt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore salvataggio parcella");
        return;
      }
      setRateDrafts((prev) => ({
        ...prev,
        [userId]: { name: "", hourly: "100", minutes: "30", vatExempt: true },
      }));
      setSuccess("Nuova parcella oraria aggiunta.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteRate(rateId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/service-rates?id=${encodeURIComponent(rateId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Impossibile rimuovere la parcella");
        return;
      }
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  function formatEuro(cents: number) {
    return (cents / 100).toLocaleString("it-IT", {
      style: "currency",
      currency: "EUR",
    });
  }

  function roleBadge(r: StaffItem["role"]) {
    if (r === "CLINIC_ADMIN") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200 px-2.5 py-0.5 text-xs font-semibold">
          <Shield className="w-3 h-3" />
          Amministratore
        </span>
      );
    }
    if (r === "DOCTOR") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 text-xs font-semibold">
          <Stethoscope className="w-3 h-3" />
          Medico / Sanitario
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold">
        <UserCog className="w-3 h-3" />
        Segreteria (Solo Anagrafica)
      </span>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Reparti, Collaboratori e Parcelle Orarie
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Organizza i reparti clinici, assegna o modifica i professionisti con ruoli RBAC GDPR e definisci le tariffe orarie.
        </p>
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

      {/* SEZIONE 1: REPARTI */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">1. Reparti del Poliambulatorio</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ogni reparto ha un colore dedicato nel calendario e può condividere collaboratori e macchinari.
            </p>
          </div>
        </div>

        {isAdmin && (
          <form
            onSubmit={handleCreateDepartment}
            className="flex flex-wrap items-end gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200"
          >
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome Reparto (es. Cardiologia, Fisioterapia, Odontoiatria)
              </label>
              <input
                type="text"
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Inserisci nome reparto..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Colore Agenda
              </label>
              <div className="flex items-center gap-2 h-9.5">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDeptColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full transition ${
                      deptColor === c ? "ring-2 ring-offset-2 ring-slate-900 scale-110" : "opacity-80"
                    }`}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 text-sm transition disabled:opacity-50"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Aggiungi Reparto</span>
            </button>
          </form>
        )}

        {departments.length === 0 ? (
          <p className="text-sm text-slate-500 italic">
            Nessun reparto creato. Crea il primo reparto qui sopra per assegnare collaboratori e macchinari.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((dept) => (
              <div
                key={dept.id}
                className="rounded-xl border border-slate-200 p-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-4 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: dept.color }}
                  />
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">{dept.name}</h3>
                    <p className="text-xs text-slate-500">
                      {dept._count.members} collaboratori • {dept._count.machines} macchinari
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SEZIONE 2: REGISTRAZIONE NUOVO COLLABORATORE */}
      {isAdmin && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              2. Aggiungi Collaboratore & Profilo GDPR
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Il personale di <strong>Segreteria (STAFF)</strong> può gestire appuntamenti e fatture ma è bloccato dalla lettura delle cartelle cliniche (Art. 9 GDPR).
            </p>
          </div>

          <form onSubmit={handleCreateStaff} className="space-y-4">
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
                  placeholder="Elena"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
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
                  placeholder="Bianchi"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Accesso *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="dott.bianchi@clinica.it"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password Iniziale (min. 10 car.) *
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password temporanea"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ruolo & Permessi GDPR *
                </label>
                <select
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "DOCTOR" | "STAFF" | "CLINIC_ADMIN")
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="DOCTOR">
                    Medico / Professionista Sanitario (Accesso Cartelle Cliniche + Calendario)
                  </option>
                  <option value="STAFF">
                    Segreteria / Accettazione (Calendario + Anagrafica + Fatture, NO Cartelle Cliniche)
                  </option>
                  <option value="CLINIC_ADMIN">
                    Amministratore Struttura (Controllo Completo + Audit Log)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reparti di appartenenza (selezionabili anche più di uno)
                </label>
                {departments.length === 0 ? (
                  <p className="text-xs text-slate-400 pt-2">
                    Crea prima almeno un reparto nella sezione 1.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {departments.map((dept) => {
                      const active = selectedDeptIds.includes(dept.id);
                      return (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => toggleDepartment(dept.id)}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "border-blue-600 bg-blue-50 text-blue-800"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: dept.color }}
                          />
                          <span>{dept.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {role === "DOCTOR" && (
              <div className="rounded-xl bg-blue-50/60 border border-blue-100 p-4 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Prima Prestazione / Parcella
                  </label>
                  <input
                    type="text"
                    value={initialServiceName}
                    onChange={(e) => setInitialServiceName(e.target.value)}
                    placeholder="Es. Prima Visita Cardiologica"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Parcella Oraria (€ / ora)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={initialHourlyRate}
                    onChange={(e) => setInitialHourlyRate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Durata Standard (minuti)
                  </label>
                  <input
                    type="number"
                    min="5"
                    step="5"
                    value={initialMinutes}
                    onChange={(e) => setInitialMinutes(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={initialVatExempt}
                    onChange={(e) => setInitialVatExempt(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Esente IVA Art. 10 (Prestazione Sanitaria)</span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-sm transition disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>Registra Collaboratore</span>
            </button>
          </form>
        </div>
      )}

      {/* SEZIONE 3: ELENCO COLLABORATORI E PARCELLE ORARIE */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          3. Team del Poliambulatorio & Listino Parcelle Orarie ({staff.length})
        </h2>

        <div className="space-y-4">
          {staff.map((member) => {
            const isEditing = editingUserId === member.id;
            const draft = rateDrafts[member.id] || {
              name: "",
              hourly: "100",
              minutes: "30",
              vatExempt: true,
            };

            return (
              <div
                key={member.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-base font-bold text-slate-900">
                        {member.firstName} {member.lastName}
                      </h3>
                      {roleBadge(member.role)}
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          member.totpEnabled
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {member.totpEnabled ? "2FA Attiva" : "2FA da attivare al 1° login"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{member.email}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {member.departments.length === 0 ? (
                        <span className="text-xs text-slate-400">Nessun reparto assegnato</span>
                      ) : (
                        member.departments.map(({ department }) => (
                          <span
                            key={department.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: department.color }}
                            />
                            {department.name}
                          </span>
                        ))
                      )}
                    </div>

                    {isAdmin && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEditingMember(member)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-3 py-1.5 text-xs transition"
                      >
                        <Pencil className="w-3.5 h-3.5 text-blue-600" />
                        <span>Modifica Profilo</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* PANNELLO MODIFICA PROFILO COLLABORATORE */}
                {isAdmin && isEditing && (
                  <form
                    onSubmit={handleSaveEditedMember}
                    className="rounded-xl bg-slate-50 border border-blue-200 p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-slate-900">
                        Modifica Profilo: {member.firstName} {member.lastName}
                      </h4>
                      <button
                        type="button"
                        onClick={cancelEditingMember}
                        className="text-slate-400 hover:text-slate-700 p-1"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nome *
                        </label>
                        <input
                          type="text"
                          required
                          value={editFirstName}
                          onChange={(e) => setEditFirstName(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Cognome *
                        </label>
                        <input
                          type="text"
                          required
                          value={editLastName}
                          onChange={(e) => setEditLastName(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email Accesso *
                        </label>
                        <input
                          type="email"
                          required
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Ruolo & Permessi GDPR *
                        </label>
                        <select
                          value={editRole}
                          disabled={member.id === currentUserId}
                          onChange={(e) =>
                            setEditRole(
                              e.target.value as "DOCTOR" | "STAFF" | "CLINIC_ADMIN"
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                        >
                          <option value="DOCTOR">
                            Medico / Professionista Sanitario (Cartelle Cliniche + Calendario)
                          </option>
                          <option value="STAFF">
                            Segreteria / Accettazione (Calendario + Anagrafica + Fatture, NO Cartelle)
                          </option>
                          <option value="CLINIC_ADMIN">
                            Amministratore Struttura (Controllo Completo + Audit Log)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Reparti assegnati
                        </label>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {departments.map((dept) => {
                            const active = editDeptIds.includes(dept.id);
                            return (
                              <button
                                key={dept.id}
                                type="button"
                                onClick={() => toggleEditDepartment(dept.id)}
                                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                  active
                                    ? "border-blue-600 bg-blue-50 text-blue-800"
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                }`}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full"
                                  style={{ backgroundColor: dept.color }}
                                />
                                <span>{dept.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nuova Password (lascia vuoto per non cambiarla)
                        </label>
                        <input
                          type="password"
                          minLength={10}
                          value={editNewPassword}
                          onChange={(e) => setEditNewPassword(e.target.value)}
                          placeholder="Minimo 10 caratteri..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center pt-5">
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editReset2FA}
                            onChange={(e) => setEditReset2FA(e.target.checked)}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                          <span>
                            Resetta 2FA (richiede nuova scansione QR Code al prossimo accesso)
                          </span>
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={loading}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 text-xs transition disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Salva Modifiche</span>
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditingMember}
                          className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold px-4 py-2 text-xs transition"
                        >
                          Annulla
                        </button>
                      </div>

                      {member.id !== currentUserId && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handleDeactivateMember(member)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold px-3 py-2 text-xs transition"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Disattiva Collaboratore</span>
                        </button>
                      )}
                    </div>
                  </form>
                )}

                {/* Parcelle orarie del collaboratore */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <Euro className="w-3.5 h-3.5 text-blue-600" />
                    <span>Parcelle Orarie & Prestazioni Abilitate</span>
                  </div>

                  {member.serviceRates.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nessuna parcella oraria configurata per questo collaboratore.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {member.serviceRates.map((rate) => {
                        const estimatedVisitCents = Math.round(
                          (rate.hourlyRateCents * rate.defaultMinutes) / 60
                        );
                        return (
                          <div
                            key={rate.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                          >
                            <div>
                              <p className="font-semibold text-sm text-slate-900">
                                {rate.serviceName}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">
                                <strong>{formatEuro(rate.hourlyRateCents)}/ora</strong> • Durata{" "}
                                {rate.defaultMinutes} min (Quota visita:{" "}
                                <strong>{formatEuro(estimatedVisitCents)}</strong>) •{" "}
                                {rate.isVatExempt ? "Esente IVA Art. 10" : "IVA 22%"}
                              </p>
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRate(rate.id)}
                                title="Elimina parcella"
                                className="text-slate-400 hover:text-red-600 p-1.5 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {isAdmin && (
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        placeholder="Nome prestazione (es. Ecografia)"
                        value={draft.name}
                        onChange={(e) =>
                          setRateDrafts((prev) => ({
                            ...prev,
                            [member.id]: { ...draft, name: e.target.value },
                          }))
                        }
                        className="flex-1 min-w-[190px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="€/ora"
                        value={draft.hourly}
                        onChange={(e) =>
                          setRateDrafts((prev) => ({
                            ...prev,
                            [member.id]: { ...draft, hourly: e.target.value },
                          }))
                        }
                        className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min="5"
                        step="5"
                        placeholder="Minuti"
                        value={draft.minutes}
                        onChange={(e) =>
                          setRateDrafts((prev) => ({
                            ...prev,
                            [member.id]: { ...draft, minutes: e.target.value },
                          }))
                        }
                        className="w-20 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <label className="flex items-center gap-1.5 text-xs text-slate-600 px-2">
                        <input
                          type="checkbox"
                          checked={draft.vatExempt}
                          onChange={(e) =>
                            setRateDrafts((prev) => ({
                              ...prev,
                              [member.id]: { ...draft, vatExempt: e.target.checked },
                            }))
                          }
                        />
                        <span>Esente IVA</span>
                      </label>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleAddRate(member.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3 py-1.5 text-xs transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Aggiungi Parcella</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
