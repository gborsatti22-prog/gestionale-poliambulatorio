import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { ShieldCheck, Users, Cpu, Calendar, Receipt } from "lucide-react";

export const instant = false;

export default async function DashboardHomePage() {
  const session = await getSession();
  if (!session) return null;

  const [departmentsCount, staffCount, machinesCount, patientsCount, auditCount] =
    await Promise.all([
      prisma.department.count({ where: { clinicId: session.clinicId } }),
      prisma.user.count({ where: { clinicId: session.clinicId } }),
      prisma.machine.count({ where: { clinicId: session.clinicId } }),
      prisma.patientIdentity.count({ where: { clinicId: session.clinicId } }),
      prisma.auditLog.count({ where: { clinicId: session.clinicId } }),
    ]);

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Centrale Operativa Poliambulatorio
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Accesso verificato con autenticazione a due fattori (2FA) e tracciato su Audit Log.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-800">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Cifratura AES-256 Attiva • {auditCount} eventi registrati</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>Reparti Attivi</span>
            <Calendar className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{departmentsCount}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>Collaboratori</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{staffCount}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>Macchinari</span>
            <Cpu className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{machinesCount}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>Pazienti in Archivio</span>
            <Receipt className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{patientsCount}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <h2 className="text-lg font-bold text-slate-900">
          Stato di avanzamento moduli del gestionale
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          L&apos;infrastruttura di sicurezza, la registrazione e la 2FA sono operative. I prossimi moduli da attivare:
        </p>
        <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
          <li>• <strong>Modulo 1:</strong> Reparti, Collaboratori e Parcelle orarie differenziate per prestazione</li>
          <li>• <strong>Modulo 2:</strong> Macchinari e assegnazione multi-reparto</li>
          <li>• <strong>Modulo 3:</strong> Calendario Personale e di Reparto con gestione sovrapposizioni</li>
          <li>• <strong>Modulo 4:</strong> Archivio Storico Pazienti e Cartelle Cliniche cifrate AES-256</li>
          <li>• <strong>Modulo 5:</strong> Fatturazione Duale (Ambulatorio vs Medico) + Sistema TS + Audit Log</li>
        </ul>
      </div>
    </div>
  );
}
