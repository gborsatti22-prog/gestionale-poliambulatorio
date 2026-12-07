"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar as CalendarIcon,
  Plus,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Cpu,
  User,
  Clock,
  Trash2,
  X,
  Layers,
  UserCheck,
} from "lucide-react";

export interface CalendarAppointment {
  id: string;
  departmentId: string;
  departmentName: string;
  departmentColor: string;
  professionalId: string;
  professionalName: string;
  patientId: string;
  patientName: string;
  patientFiscalCode: string;
  serviceRateId: string | null;
  serviceName: string | null;
  hourlyRateCents: number | null;
  machineId: string | null;
  machineName: string | null;
  startTime: string;
  endTime: string;
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  adminNotes: string | null;
}

export interface CalendarDepartment {
  id: string;
  name: string;
  color: string;
}

export interface CalendarProfessional {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
  departmentIds: string[];
  serviceRates: {
    id: string;
    serviceName: string;
    hourlyRateCents: number;
    defaultMinutes: number;
    isVatExempt: boolean;
  }[];
}

export interface CalendarMachine {
  id: string;
  name: string;
  serialNumber: string | null;
  departmentIds: string[];
}

export interface CalendarPatient {
  id: string;
  firstName: string;
  lastName: string;
  fiscalCode: string;
}

interface ConflictItem {
  type: "MACHINE" | "PROFESSIONAL" | "PATIENT";
  appointmentId: string;
  message: string;
}

interface PositionedAppointment extends CalendarAppointment {
  colIndex: number;
  numCols: number;
  conflictLabels: string[];
}

interface Props {
  appointments: CalendarAppointment[];
  departments: CalendarDepartment[];
  professionals: CalendarProfessional[];
  machines: CalendarMachine[];
  patients: CalendarPatient[];
  currentUserId: string;
}

const START_HOUR = 7;
const END_HOUR = 21;
const HOUR_HEIGHT = 84;

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatTimeHHMM(date: Date): string {
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function addMinutesToTimeStr(timeStr: string, minutesToAdd: number): string {
  const [hStr, mStr] = timeStr.split(":");
  const totalMinutes =
    (parseInt(hStr || "9", 10) * 60 + parseInt(mStr || "0", 10) + minutesToAdd) %
    (24 * 60);
  const nh = Math.floor(totalMinutes / 60);
  const nm = totalMinutes % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}

function getMondayOfWeek(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return date;
}

const STATUS_LABELS: Record<
  CalendarAppointment["status"],
  { label: string; badgeClass: string }
> = {
  SCHEDULED: {
    label: "Programmato",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  IN_PROGRESS: {
    label: "In Corso",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  COMPLETED: {
    label: "Completato",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
  CANCELLED: {
    label: "Annullato",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  NO_SHOW: {
    label: "Assente",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
};

export default function CalendarioManager({
  appointments,
  departments,
  professionals,
  machines,
  patients,
  currentUserId,
}: Props) {
  const router = useRouter();

  // Filtri Agenda
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    toLocalDateStr(new Date())
  );
  const [viewMode, setViewMode] = useState<"day" | "week">("day");
  const [scopeFilter, setScopeFilter] = useState<
    "ALL" | "MY_PERSONAL" | "DEPARTMENT" | "PROFESSIONAL"
  >("ALL");
  const [filterDepartmentId, setFilterDepartmentId] = useState<string>(
    departments[0]?.id ?? ""
  );
  const [filterProfessionalId, setFilterProfessionalId] = useState<string>(
    professionals[0]?.id ?? ""
  );
  const [showCancelled, setShowCancelled] = useState(false);

  // Stato Modulo Nuovo Appuntamento
  const [showNewModal, setShowNewModal] = useState(false);
  const [formPatientSearch, setFormPatientSearch] = useState("");
  const [formPatientId, setFormPatientId] = useState<string>(patients[0]?.id ?? "");
  const [formDepartmentId, setFormDepartmentId] = useState<string>(
    departments[0]?.id ?? ""
  );
  const [formProfessionalId, setFormProfessionalId] = useState<string>(
    professionals[0]?.id ?? ""
  );
  const [formServiceRateId, setFormServiceRateId] = useState<string>("");
  const [formMachineId, setFormMachineId] = useState<string>("");
  const [formDate, setFormDate] = useState<string>(() => toLocalDateStr(new Date()));
  const [formStartTime, setFormStartTime] = useState<string>("09:00");
  const [formEndTime, setFormEndTime] = useState<string>("09:30");
  const [formNotes, setFormNotes] = useState<string>("");

  // Stato Gestione Conflitti / Sovrapposizioni
  const [pendingConflicts, setPendingConflicts] = useState<ConflictItem[]>([]);

  // Stato Dettaglio / Modifica Appuntamento Selezionato
  const [selectedAppointment, setSelectedAppointment] =
    useState<PositionedAppointment | null>(null);
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editMachineId, setEditMachineId] = useState("");
  const [editStatus, setEditStatus] =
    useState<CalendarAppointment["status"]>("SCHEDULED");
  const [editConflicts, setEditConflicts] = useState<ConflictItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filtra professionisti e macchinari disponibili per il reparto selezionato nel form
  const availableProfessionalsForDept = useMemo(() => {
    if (!formDepartmentId) return professionals;
    const assigned = professionals.filter(
      (p) =>
        p.departmentIds.length === 0 || p.departmentIds.includes(formDepartmentId)
    );
    return assigned.length > 0 ? assigned : professionals;
  }, [professionals, formDepartmentId]);

  const availableMachinesForDept = useMemo(() => {
    if (!formDepartmentId) return machines;
    return machines.filter((m) => m.departmentIds.includes(formDepartmentId));
  }, [machines, formDepartmentId]);

  const selectedFormProfessional = useMemo(
    () => professionals.find((p) => p.id === formProfessionalId) ?? null,
    [professionals, formProfessionalId]
  );

  const selectedFormRate = useMemo(
    () =>
      selectedFormProfessional?.serviceRates.find(
        (r) => r.id === formServiceRateId
      ) ?? null,
    [selectedFormProfessional, formServiceRateId]
  );

  const filteredFormPatients = useMemo(() => {
    const q = formPatientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.firstName.toLowerCase().includes(q) ||
        p.lastName.toLowerCase().includes(q) ||
        `${p.lastName} ${p.firstName}`.toLowerCase().includes(q) ||
        p.fiscalCode.toLowerCase().includes(q)
    );
  }, [patients, formPatientSearch]);

  // Calcola conflitti reali su TUTTI gli appuntamenti della struttura (anche tra reparti diversi!)
  const globalConflictMap = useMemo(() => {
    const map = new Map<string, string[]>();
    const activeApts = appointments.filter(
      (a) => a.status !== "CANCELLED" && a.status !== "NO_SHOW"
    );

    for (let i = 0; i < activeApts.length; i++) {
      const a = activeApts[i];
      const aStart = new Date(a.startTime).getTime();
      const aEnd = new Date(a.endTime).getTime();
      const labels: string[] = [];

      for (let j = 0; j < activeApts.length; j++) {
        if (i === j) continue;
        const b = activeApts[j];
        const bStart = new Date(b.startTime).getTime();
        const bEnd = new Date(b.endTime).getTime();

        if (aStart < bEnd && aEnd > bStart) {
          if (a.machineId && a.machineId === b.machineId) {
            labels.push(`Macchinario condiviso (${b.departmentName})`);
          }
          if (a.professionalId === b.professionalId) {
            labels.push(`Doppia visita medico (${b.departmentName})`);
          }
          if (a.patientId === b.patientId) {
            labels.push(`Sovrapposizione paziente (${b.departmentName})`);
          }
        }
      }

      if (labels.length > 0) {
        map.set(a.id, Array.from(new Set(labels)));
      }
    }
    return map;
  }, [appointments]);

  // Filtra gli appuntamenti in base alla vista attiva (Poliambulatorio / Personale / Reparto / Medico)
  const visibleAppointments = useMemo(() => {
    return appointments.filter((apt) => {
      if (!showCancelled && (apt.status === "CANCELLED" || apt.status === "NO_SHOW")) {
        return false;
      }
      if (scopeFilter === "MY_PERSONAL") {
        return apt.professionalId === currentUserId;
      }
      if (scopeFilter === "DEPARTMENT" && filterDepartmentId) {
        return apt.departmentId === filterDepartmentId;
      }
      if (scopeFilter === "PROFESSIONAL" && filterProfessionalId) {
        return apt.professionalId === filterProfessionalId;
      }
      return true;
    });
  }, [
    appointments,
    showCancelled,
    scopeFilter,
    currentUserId,
    filterDepartmentId,
    filterProfessionalId,
  ]);

  // Algoritmo di posizionamento affiancato (Side-by-Side) per gli impegni sovrapposti del giorno
  const positionedDayAppointments = useMemo(() => {
    const dayApts = visibleAppointments
      .filter((apt) => toLocalDateStr(new Date(apt.startTime)) === selectedDate)
      .sort((a, b) => {
        const diff =
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
        if (diff !== 0) return diff;
        return new Date(a.endTime).getTime() - new Date(b.endTime).getTime();
      });

    if (dayApts.length === 0) return [];

    // Raggruppa gli appuntamenti sovrapposti in cluster connessi
    const clusters: CalendarAppointment[][] = [];
    let currentCluster: CalendarAppointment[] = [];
    let clusterMaxEnd = 0;

    for (const apt of dayApts) {
      const start = new Date(apt.startTime).getTime();
      const end = new Date(apt.endTime).getTime();
      if (currentCluster.length === 0 || start < clusterMaxEnd) {
        currentCluster.push(apt);
        clusterMaxEnd = Math.max(clusterMaxEnd, end);
      } else {
        clusters.push(currentCluster);
        currentCluster = [apt];
        clusterMaxEnd = end;
      }
    }
    if (currentCluster.length > 0) {
      clusters.push(currentCluster);
    }

    const result: PositionedAppointment[] = [];

    for (const cluster of clusters) {
      const columnEnds: number[] = [];
      const assigned: { apt: CalendarAppointment; colIndex: number }[] = [];

      for (const apt of cluster) {
        const start = new Date(apt.startTime).getTime();
        const end = new Date(apt.endTime).getTime();

        let placedCol = columnEnds.findIndex((colEnd) => colEnd <= start);
        if (placedCol === -1) {
          placedCol = columnEnds.length;
          columnEnds.push(end);
        } else {
          columnEnds[placedCol] = end;
        }
        assigned.push({ apt, colIndex: placedCol });
      }

      const numCols = columnEnds.length;
      for (const item of assigned) {
        result.push({
          ...item.apt,
          colIndex: item.colIndex,
          numCols,
          conflictLabels: globalConflictMap.get(item.apt.id) ?? [],
        });
      }
    }

    return result;
  }, [visibleAppointments, selectedDate, globalConflictMap]);

  // Giorni della settimana corrente per la vista settimanale
  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const dateStr = toLocalDateStr(d);
      const dayItems = visibleAppointments
        .filter((a) => toLocalDateStr(new Date(a.startTime)) === dateStr)
        .sort(
          (a, b) =>
            new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
        );
      return {
        date: d,
        dateStr,
        items: dayItems,
      };
    });
  }, [selectedDate, visibleAppointments]);

  function shiftDate(days: number) {
    const [y, m, d] = selectedDate.split("-").map(Number);
    const current = new Date(y, m - 1, d);
    current.setDate(current.getDate() + days);
    setSelectedDate(toLocalDateStr(current));
  }

  function handleDepartmentChangeInForm(newDeptId: string) {
    setFormDepartmentId(newDeptId);
    setPendingConflicts([]);

    const compatibleProfs = professionals.filter(
      (p) => p.departmentIds.length === 0 || p.departmentIds.includes(newDeptId)
    );
    if (
      compatibleProfs.length > 0 &&
      !compatibleProfs.some((p) => p.id === formProfessionalId)
    ) {
      const nextProf = compatibleProfs[0];
      setFormProfessionalId(nextProf.id);
      const firstRate = nextProf.serviceRates[0];
      setFormServiceRateId(firstRate?.id ?? "");
      if (firstRate) {
        setFormEndTime(
          addMinutesToTimeStr(formStartTime, firstRate.defaultMinutes)
        );
      }
    }

    const compatibleMachines = machines.filter((m) =>
      m.departmentIds.includes(newDeptId)
    );
    if (
      formMachineId &&
      !compatibleMachines.some((m) => m.id === formMachineId)
    ) {
      setFormMachineId("");
    }
  }

  function handleProfessionalChangeInForm(newProfId: string) {
    setFormProfessionalId(newProfId);
    setPendingConflicts([]);
    const prof = professionals.find((p) => p.id === newProfId);
    const firstRate = prof?.serviceRates[0];
    setFormServiceRateId(firstRate?.id ?? "");
    if (firstRate) {
      setFormEndTime(
        addMinutesToTimeStr(formStartTime, firstRate.defaultMinutes)
      );
    }
  }

  function handleRateChangeInForm(newRateId: string) {
    setFormServiceRateId(newRateId);
    const rate = selectedFormProfessional?.serviceRates.find(
      (r) => r.id === newRateId
    );
    if (rate) {
      setFormEndTime(addMinutesToTimeStr(formStartTime, rate.defaultMinutes));
    }
  }

  function handleStartTimeChangeInForm(newStart: string) {
    setFormStartTime(newStart);
    setPendingConflicts([]);
    const duration = selectedFormRate?.defaultMinutes ?? 30;
    setFormEndTime(addMinutesToTimeStr(newStart, duration));
  }

  async function submitNewAppointment(allowOverlap: boolean) {
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const startIso = new Date(`${formDate}T${formStartTime}:00`).toISOString();
      const endIso = new Date(`${formDate}T${formEndTime}:00`).toISOString();

      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentId: formDepartmentId,
          professionalId: formProfessionalId,
          patientId: formPatientId,
          serviceRateId: formServiceRateId || null,
          machineId: formMachineId || null,
          startTime: startIso,
          endTime: endIso,
          adminNotes: formNotes,
          allowOverlap,
        }),
      });

      const data = await res.json();

      if (res.status === 409 && data.requiresOverlapConfirmation) {
        setPendingConflicts(data.conflicts || []);
        return;
      }

      if (!res.ok) {
        setError(data.error || "Errore durante la prenotazione");
        return;
      }

      setPendingConflicts([]);
      setShowNewModal(false);
      setFormNotes("");
      setSelectedDate(formDate);
      setSuccess(
        allowOverlap
          ? "Appuntamento salvato con sovrapposizione autorizzata."
          : "Appuntamento registrato in agenda."
      );
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  function openAppointmentDetails(apt: PositionedAppointment) {
    setSelectedAppointment(apt);
    setEditStartTime(formatTimeHHMM(new Date(apt.startTime)));
    setEditEndTime(formatTimeHHMM(new Date(apt.endTime)));
    setEditMachineId(apt.machineId ?? "");
    setEditStatus(apt.status);
    setEditConflicts([]);
  }

  async function handleUpdateAppointment(allowOverlap: boolean) {
    if (!selectedAppointment) return;
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const aptDateStr = toLocalDateStr(new Date(selectedAppointment.startTime));
      const startIso = new Date(
        `${aptDateStr}T${editStartTime}:00`
      ).toISOString();
      const endIso = new Date(`${aptDateStr}T${editEndTime}:00`).toISOString();

      const res = await fetch("/api/appointments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: selectedAppointment.id,
          status: editStatus,
          machineId: editMachineId || null,
          startTime: startIso,
          endTime: endIso,
          allowOverlap,
        }),
      });

      const data = await res.json();

      if (res.status === 409 && data.requiresOverlapConfirmation) {
        setEditConflicts(data.conflicts || []);
        return;
      }

      if (!res.ok) {
        setError(data.error || "Errore aggiornamento appuntamento");
        return;
      }

      setEditConflicts([]);
      setSelectedAppointment(null);
      setSuccess("Appuntamento aggiornato.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteAppointment(appointmentId: string) {
    const ok = window.confirm(
      "Vuoi eliminare definitivamente questo appuntamento dall'agenda?"
    );
    if (!ok) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/appointments?id=${encodeURIComponent(appointmentId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Impossibile eliminare l'appuntamento");
        return;
      }
      setSelectedAppointment(null);
      setSuccess("Appuntamento rimosso dall'agenda.");
      router.refresh();
    } catch {
      setError("Errore di rete.");
    } finally {
      setLoading(false);
    }
  }

  const hoursList = Array.from(
    { length: END_HOUR - START_HOUR + 1 },
    (_, i) => START_HOUR + i
  );

  const estimatedPriceEuro = useMemo(() => {
    if (!selectedFormRate) return null;
    const [sh, sm] = formStartTime.split(":").map(Number);
    const [eh, em] = formEndTime.split(":").map(Number);
    const diffMins = eh * 60 + em - (sh * 60 + sm);
    if (diffMins <= 0) return null;
    const cents = Math.round((selectedFormRate.hourlyRateCents * diffMins) / 60);
    return (cents / 100).toLocaleString("it-IT", {
      style: "currency",
      currency: "EUR",
    });
  }, [selectedFormRate, formStartTime, formEndTime]);

  const missingPrereqs =
    departments.length === 0 ||
    professionals.length === 0 ||
    patients.length === 0;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Calendario Reparti & Agende Personali
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestione multi-reparto, macchinari condivisi e rilevamento automatico degli impegni sovrapposti.
          </p>
        </div>

        <button
          type="button"
          disabled={missingPrereqs}
          onClick={() => {
            setError(null);
            setSuccess(null);
            setPendingConflicts([]);
            setFormDate(selectedDate);
            setShowNewModal(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 text-sm transition disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Nuovo Appuntamento</span>
        </button>
      </div>

      {missingPrereqs && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          Per prenotare un appuntamento assicurati di aver creato almeno un{" "}
          <Link href="/dashboard/collaboratori" className="underline font-semibold">
            Reparto e un Collaboratore
          </Link>{" "}
          e almeno un{" "}
          <Link href="/dashboard/pazienti" className="underline font-semibold">
            Paziente in anagrafica
          </Link>
          .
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

      {/* BARRA FILTRI AGENDA (PERSONALE vs REPARTO vs POLIAMBULATORIO) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Selettore Ambito */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScopeFilter("ALL")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold border transition ${
                scopeFilter === "ALL"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Tutto il Poliambulatorio</span>
            </button>

            <button
              type="button"
              onClick={() => setScopeFilter("MY_PERSONAL")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold border transition ${
                scopeFilter === "MY_PERSONAL"
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>La Mia Agenda (Personale)</span>
            </button>

            {/* Filtro per Reparto */}
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
              <span className="text-xs text-slate-500 font-medium">Reparto:</span>
              <select
                value={scopeFilter === "DEPARTMENT" ? filterDepartmentId : ""}
                onChange={(e) => {
                  if (!e.target.value) {
                    setScopeFilter("ALL");
                  } else {
                    setFilterDepartmentId(e.target.value);
                    setScopeFilter("DEPARTMENT");
                  }
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="">-- Tutti i reparti --</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtro per Singolo Professionista */}
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
              <span className="text-xs text-slate-500 font-medium">Medico:</span>
              <select
                value={
                  scopeFilter === "PROFESSIONAL" ? filterProfessionalId : ""
                }
                onChange={(e) => {
                  if (!e.target.value) {
                    setScopeFilter("ALL");
                  } else {
                    setFilterProfessionalId(e.target.value);
                    setScopeFilter("PROFESSIONAL");
                  }
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="">-- Tutti i collaboratori --</option>
                {professionals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Toggle Giorno / Settimana & Navigazione Data */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode("day")}
                className={`px-3 py-1.5 rounded-md transition ${
                  viewMode === "day"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Giorno
              </button>
              <button
                type="button"
                onClick={() => setViewMode("week")}
                className={`px-3 py-1.5 rounded-md transition ${
                  viewMode === "week"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Settimana
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftDate(viewMode === "day" ? -1 : -7)}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                title="Precedente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(toLocalDateStr(new Date()))}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
              >
                Oggi
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-800"
              />
              <button
                type="button"
                onClick={() => shiftDate(viewMode === "day" ? 1 : 7)}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                title="Successivo"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Legenda Reparti & Opzione Annullati */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {departments.map((dept) => (
              <span
                key={dept.id}
                className="inline-flex items-center gap-1.5 text-slate-600 font-medium"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: dept.color }}
                />
                {dept.name}
              </span>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showCancelled}
              onChange={(e) => setShowCancelled(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>Mostra appuntamenti annullati / assenti</span>
          </label>
        </div>
      </div>

      {/* VISTA GIORNALIERA A FASCE ORARIE CON SOVRAPPOSIZIONI AFFIANCATE */}
      {viewMode === "day" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 capitalize">
              <CalendarIcon className="w-4 h-4 text-blue-600" />
              <span>
                {new Date(`${selectedDate}T12:00:00`).toLocaleDateString("it-IT", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {positionedDayAppointments.length} appuntamenti in vista
            </span>
          </div>

          <div className="overflow-x-auto">
            <div
              className="relative min-w-[720px]"
              style={{ height: `${(END_HOUR - START_HOUR + 1) * HOUR_HEIGHT}px` }}
            >
              {/* Griglia Oraria */}
              {hoursList.map((hour, idx) => (
                <div
                  key={hour}
                  style={{ top: `${idx * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                  className="absolute inset-x-0 border-b border-slate-100 flex"
                >
                  <div style={{ width: "72px" }} className="shrink-0 pr-3 pt-1.5 text-right text-xs font-mono font-semibold text-slate-400 border-r border-slate-200 bg-slate-50/50">
                    {String(hour).padStart(2, "0")}:00
                  </div>
                  <div
                    onClick={() => {
                      if (missingPrereqs) return;
                      const startStr = `${String(hour).padStart(2, "0")}:00`;
                      setFormDate(selectedDate);
                      setFormStartTime(startStr);
                      setFormEndTime(
                        addMinutesToTimeStr(
                          startStr,
                          selectedFormRate?.defaultMinutes ?? 30
                        )
                      );
                      setPendingConflicts([]);
                      setShowNewModal(true);
                    }}
                    title="Clicca per prenotare in questa fascia oraria"
                    className="flex-1 hover:bg-blue-50/30 cursor-pointer transition"
                  />
                </div>
              ))}

              {/* Blocchi Appuntamenti Posizionati (Affiancati se sovrapposti) */}
              <div style={{ left: "72px", right: "8px" }} className="absolute top-0 bottom-0 pointer-events-none">
                {positionedDayAppointments.map((apt) => {
                  const start = new Date(apt.startTime);
                  const end = new Date(apt.endTime);
                  const startMinutesFromOrigin =
                    (start.getHours() - START_HOUR) * 60 + start.getMinutes();
                  const durationMinutes = Math.max(
                    20,
                    (end.getTime() - start.getTime()) / 60000
                  );

                  const topPx = Math.max(
                    0,
                    (startMinutesFromOrigin / 60) * HOUR_HEIGHT
                  );
                  const heightPx = Math.max(
                    38,
                    (durationMinutes / 60) * HOUR_HEIGHT - 3
                  );
                  const widthPct = 100 / apt.numCols;
                  const leftPct = apt.colIndex * widthPct;
                  const hasConflict =
                    apt.numCols > 1 || apt.conflictLabels.length > 0;

                  return (
                    <button
                      key={apt.id}
                      type="button"
                      onClick={() => openAppointmentDetails(apt)}
                      style={{
                        top: `${topPx}px`,
                        height: `${heightPx}px`,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        borderLeftColor: apt.departmentColor,
                      }}
                      className={`absolute pointer-events-auto text-left rounded-xl border border-slate-200 border-l-4 px-3 py-1.5 shadow-xs transition hover:shadow-md overflow-hidden flex flex-col justify-between ${
                        hasConflict
                          ? "bg-amber-50/95 border-amber-300"
                          : "bg-white/95"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 truncate">
                            <span>
                              {formatTimeHHMM(start)}–{formatTimeHHMM(end)}
                            </span>
                            <span>•</span>
                            <span className="truncate">{apt.patientName}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 truncate">
                            <strong>{apt.departmentName}</strong> —{" "}
                            {apt.professionalName}
                            {apt.serviceName ? ` (${apt.serviceName})` : ""}
                          </p>
                        </div>

                        {hasConflict && (
                          <span
                            title={
                              apt.conflictLabels.join(" | ") ||
                              "Impegno sovrapposto"
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-amber-500 text-white px-1.5 py-0.5 text-[10px] font-bold shrink-0"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Sovrapposto</span>
                          </span>
                        )}
                      </div>

                      {heightPx >= 58 && (
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                          {apt.machineName ? (
                            <span className="inline-flex items-center gap-1 text-blue-700 font-medium truncate">
                              <Cpu className="w-3 h-3 shrink-0" />
                              <span className="truncate">{apt.machineName}</span>
                            </span>
                          ) : (
                            <span />
                          )}
                          <span
                            className={`px-1.5 py-0.2 rounded border text-[10px] font-semibold ${
                              STATUS_LABELS[apt.status].badgeClass
                            }`}
                          >
                            {STATUS_LABELS[apt.status].label}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VISTA SETTIMANALE */}
      {viewMode === "week" && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const isSelected = day.dateStr === selectedDate;
            return (
              <div
                key={day.dateStr}
                className={`bg-white rounded-2xl border p-3.5 space-y-3 min-h-[340px] flex flex-col ${
                  isSelected ? "border-blue-600 ring-1 ring-blue-600" : "border-slate-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(day.dateStr);
                    setViewMode("day");
                  }}
                  className="w-full text-left border-b border-slate-100 pb-2 hover:text-blue-600"
                >
                  <p className="text-xs uppercase font-semibold text-slate-400">
                    {day.date.toLocaleDateString("it-IT", { weekday: "short" })}
                  </p>
                  <p className="text-base font-bold text-slate-900">
                    {day.date.toLocaleDateString("it-IT", {
                      day: "2-digit",
                      month: "short",
                    })}
                  </p>
                </button>

                <div className="space-y-2 flex-1">
                  {day.items.length === 0 ? (
                    <p className="text-xs text-slate-400 italic pt-2">
                      Nessuna visita
                    </p>
                  ) : (
                    day.items.map((apt) => {
                      const conflicts = globalConflictMap.get(apt.id) ?? [];
                      return (
                        <button
                          key={apt.id}
                          type="button"
                          onClick={() =>
                            openAppointmentDetails({
                              ...apt,
                              colIndex: 0,
                              numCols: 1,
                              conflictLabels: conflicts,
                            })
                          }
                          style={{ borderLeftColor: apt.departmentColor }}
                          className={`w-full text-left rounded-lg border border-slate-200 border-l-4 p-2 text-xs space-y-0.5 hover:shadow-xs transition ${
                            conflicts.length > 0 ? "bg-amber-50" : "bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold text-slate-900">
                            <span>{formatTimeHHMM(new Date(apt.startTime))}</span>
                            {conflicts.length > 0 && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                            )}
                          </div>
                          <p className="font-semibold text-slate-800 truncate">
                            {apt.patientName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {apt.professionalName}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODALE NUOVO APPUNTAMENTO */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 space-y-5 max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                Prenota Nuovo Appuntamento
              </h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitNewAppointment(false);
              }}
              className="space-y-4"
            >
              {/* Selezione Paziente */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  1. Seleziona Paziente *
                </label>
                <input
                  type="text"
                  value={formPatientSearch}
                  onChange={(e) => setFormPatientSearch(e.target.value)}
                  placeholder="Filtra paziente per cognome, nome o Codice Fiscale..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <select
                  required
                  value={formPatientId}
                  onChange={(e) => {
                    setFormPatientId(e.target.value);
                    setPendingConflicts([]);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {filteredFormPatients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.lastName} {p.firstName} — {p.fiscalCode}
                    </option>
                  ))}
                </select>
              </div>

              {/* Reparto & Collaboratore */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    2. Reparto *
                  </label>
                  <select
                    required
                    value={formDepartmentId}
                    onChange={(e) => handleDepartmentChangeInForm(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    3. Collaboratore / Medico *
                  </label>
                  <select
                    required
                    value={formProfessionalId}
                    onChange={(e) =>
                      handleProfessionalChangeInForm(e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {availableProfessionalsForDept.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.firstName} {p.lastName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Prestazione / Parcella Oraria & Macchinario */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    4. Prestazione (da Parcella Oraria)
                  </label>
                  <select
                    value={formServiceRateId}
                    onChange={(e) => handleRateChangeInForm(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Visita generica / Durata manuale --</option>
                    {selectedFormProfessional?.serviceRates.map((rate) => (
                      <option key={rate.id} value={rate.id}>
                        {rate.serviceName} ({rate.defaultMinutes} min —{" "}
                        {(rate.hourlyRateCents / 100).toFixed(2)} €/h)
                      </option>
                    ))}
                  </select>
                  {estimatedPriceEuro && (
                    <p className="text-xs text-emerald-700 font-semibold mt-1">
                      Quota calcolata su parcella oraria: {estimatedPriceEuro}{" "}
                      {selectedFormRate?.isVatExempt ? "(Esente IVA Art. 10)" : "(+ IVA)"}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    5. Macchinario / Sala (opzionale)
                  </label>
                  <select
                    value={formMachineId}
                    onChange={(e) => {
                      setFormMachineId(e.target.value);
                      setPendingConflicts([]);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">-- Nessun macchinario richiesto --</option>
                    {availableMachinesForDept.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.serialNumber ? `(${m.serialNumber})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Data e Orari */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data Visita *
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => {
                      setFormDate(e.target.value);
                      setPendingConflicts([]);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ora Inizio *
                  </label>
                  <input
                    type="time"
                    required
                    value={formStartTime}
                    onChange={(e) => handleStartTimeChangeInForm(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ora Fine *
                  </label>
                  <input
                    type="time"
                    required
                    value={formEndTime}
                    onChange={(e) => {
                      setFormEndTime(e.target.value);
                      setPendingConflicts([]);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Note organizzative di segreteria (non inserire dati clinici sensibili qui)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Es. Prima visita, portare impegnativa o esami precedenti..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {/* AVVISO SOVRAPPOSIZIONE CON OPZIONE DI CONFERMA */}
              {pendingConflicts.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-3">
                  <div className="flex items-start gap-2.5 text-amber-900">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-sm">
                        Attenzione: rilevati impegni sovrapposti!
                      </p>
                      <ul className="list-disc pl-4 space-y-1">
                        {pendingConflicts.map((c, idx) => (
                          <li key={idx}>{c.message}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => submitNewAppointment(true)}
                      className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold px-4 py-2 text-xs transition"
                    >
                      Conferma e Forza Prenotazione Sovrapposta
                    </button>
                    <span className="text-[11px] text-amber-800">
                      oppure modifica orario o macchinario qui sopra.
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 text-sm font-semibold transition disabled:opacity-50"
                >
                  {loading ? "Verifica in corso..." : "Salva Appuntamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE DETTAGLIO / MODIFICA APPUNTAMENTO ESISTENTE */}
      {selectedAppointment && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span
                  className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold text-white mb-1"
                  style={{ backgroundColor: selectedAppointment.departmentColor }}
                >
                  {selectedAppointment.departmentName}
                </span>
                <h3 className="text-lg font-bold text-slate-900">
                  {selectedAppointment.patientName}
                </h3>
                <p className="text-xs font-mono text-slate-500">
                  CF: {selectedAppointment.patientFiscalCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAppointment(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-700">
              <p className="flex items-center gap-2">
                <User className="w-4 h-4 text-blue-600" />
                <span>
                  Professionista: <strong>{selectedAppointment.professionalName}</strong>
                </span>
              </p>
              {selectedAppointment.serviceName && (
                <p className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  <span>
                    Prestazione: <strong>{selectedAppointment.serviceName}</strong>
                  </span>
                </p>
              )}
              {selectedAppointment.adminNotes && (
                <p className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-slate-600">
                  Note: {selectedAppointment.adminNotes}
                </p>
              )}
            </div>

            {selectedAppointment.conflictLabels.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Sovrapposizioni rilevate su questo slot:</span>
                </p>
                <ul className="list-disc pl-5">
                  {selectedAppointment.conflictLabels.map((lbl, i) => (
                    <li key={i}>{lbl}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ora Inizio
                </label>
                <input
                  type="time"
                  value={editStartTime}
                  onChange={(e) => {
                    setEditStartTime(e.target.value);
                    setEditConflicts([]);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ora Fine
                </label>
                <input
                  type="time"
                  value={editEndTime}
                  onChange={(e) => {
                    setEditEndTime(e.target.value);
                    setEditConflicts([]);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Macchinario
                </label>
                <select
                  value={editMachineId}
                  onChange={(e) => {
                    setEditMachineId(e.target.value);
                    setEditConflicts([]);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">-- Nessuno --</option>
                  {machines
                    .filter((m) =>
                      m.departmentIds.includes(selectedAppointment.departmentId)
                    )
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Stato Visita
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(
                      e.target.value as CalendarAppointment["status"]
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="SCHEDULED">Programmato</option>
                  <option value="IN_PROGRESS">In Corso</option>
                  <option value="COMPLETED">Completato</option>
                  <option value="CANCELLED">Annullato</option>
                  <option value="NO_SHOW">Assente (No-Show)</option>
                </select>
              </div>
            </div>

            {editConflicts.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900 space-y-2">
                <p className="font-bold">
                  La modifica crea un nuovo conflitto:
                </p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {editConflicts.map((c, idx) => (
                    <li key={idx}>{c.message}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleUpdateAppointment(true)}
                  className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold px-3 py-1.5 text-xs"
                >
                  Forza Modifica Sovrapposta
                </button>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDeleteAppointment(selectedAppointment.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold px-3 py-1.5 text-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Elimina</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedAppointment(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Chiudi
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleUpdateAppointment(false)}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-1.5 text-xs"
                >
                  Salva Modifiche
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
