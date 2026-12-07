"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Cpu, Plus, AlertCircle, CheckCircle2, Power } from "lucide-react";

interface DepartmentOption {
  id: string;
  name: string;
  color: string;
}

interface MachineItem {
  id: string;
  name: string;
  serialNumber: string | null;
  isActive: boolean;
  departments: {
    department: DepartmentOption;
  }[];
}

interface Props {
  machines: MachineItem[];
  departments: DepartmentOption[];
  currentUserRole: "CLINIC_ADMIN" | "DOCTOR" | "STAFF";
}

export default function MacchinariManager({
  machines,
  departments,
  currentUserRole,
}: Props) {
  const router = useRouter();
  const isAdmin = currentUserRole === "CLINIC_ADMIN";

  const [name, setName] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [selectedDeptIds, setSelectedDeptIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function toggleNewDept(id: string) {
    setSelectedDeptIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleCreateMachine(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/machines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          serialNumber,
          departmentIds: selectedDeptIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore nella registrazione del macchinario");
        return;
      }
      setName("");
      setSerialNumber("");
      setSelectedDeptIds([]);
      setSuccess("Macchinario registrato e collegato ai reparti selezionati.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleDepartmentOnMachine(
    machine: MachineItem,
    deptId: string
  ) {
    const currentIds = machine.departments.map((d) => d.department.id);
    const exists = currentIds.includes(deptId);
    const nextIds = exists
      ? currentIds.filter((id) => id !== deptId)
      : [...currentIds, deptId];

    if (nextIds.length === 0) {
      setError("Ogni macchinario deve restare assegnato ad almeno un reparto.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/machines", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          machineId: machine.id,
          departmentIds: nextIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Errore aggiornamento reparti macchinario");
        return;
      }
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleActive(machine: MachineItem) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/machines", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          machineId: machine.id,
          isActive: !machine.isActive,
        }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Macchinari & Sale Attrezzate Multi-Reparto
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Registra le apparecchiature diagnostiche o terapeutiche e assegnale a uno o più reparti condivisi.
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

      {isAdmin && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Registra Nuovo Macchinario
          </h2>

          <form onSubmit={handleCreateMachine} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Macchinario / Apparecchiatura *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Es. Ecografo Multidisciplinare GE Voluson"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Matricola / Numero di Serie (opzionale)
                </label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="Es. SN-2026-8841"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Reparti abilitati all&apos;utilizzo (seleziona uno o più reparti) *
              </label>
              {departments.length === 0 ? (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  Crea prima almeno un reparto nella sezione <strong>Collaboratori & Parcelle</strong>.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {departments.map((dept) => {
                    const selected = selectedDeptIds.includes(dept.id);
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => toggleNewDept(dept.id)}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          selected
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

            <button
              type="submit"
              disabled={loading || departments.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-sm transition disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Salva Macchinario</span>
            </button>
          </form>
        </div>
      )}

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          Macchinari Registrati ({machines.length})
        </h2>

        {machines.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Nessun macchinario ancora registrato nella struttura.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {machines.map((machine) => {
              const assignedIds = machine.departments.map((d) => d.department.id);
              return (
                <div
                  key={machine.id}
                  className={`bg-white rounded-2xl border p-5 space-y-4 ${
                    machine.isActive ? "border-slate-200" : "border-slate-200 opacity-65"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                        <Cpu className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-base text-slate-900">
                          {machine.name}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {machine.serialNumber
                            ? `Matricola: ${machine.serialNumber}`
                            : "Nessuna matricola indicata"}
                        </p>
                      </div>
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleToggleActive(machine)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                          machine.isActive
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-300 bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{machine.isActive ? "Operativo" : "Fuori Servizio"}</span>
                      </button>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-600 mb-2">
                      Reparti assegnati (clicca per attivare/disattivare la condivisione):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {departments.map((dept) => {
                        const isAssigned = assignedIds.includes(dept.id);
                        return (
                          <button
                            key={dept.id}
                            type="button"
                            disabled={!isAdmin || loading}
                            onClick={() =>
                              handleToggleDepartmentOnMachine(machine, dept.id)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                              isAssigned
                                ? "border-blue-600 bg-blue-50 text-blue-800"
                                : "border-slate-200 bg-white text-slate-400 hover:text-slate-700"
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: dept.color }}
                            />
                            <span>{dept.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
