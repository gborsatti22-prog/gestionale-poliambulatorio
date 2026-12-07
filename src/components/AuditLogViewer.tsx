"use client";

import React, { useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  History,
  Link2,
} from "lucide-react";

export interface AuditLogRow {
  id: string;
  createdAt: string;
  actorName: string;
  userRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  prevHash: string;
  recordHash: string;
  chainValid: boolean;
}

interface Props {
  logs: AuditLogRow[];
  isChainIntact: boolean;
}

export default function AuditLogViewer({ logs, isChainIntact }: Props) {
  const [query, setQuery] = useState("");

  const filtered = logs.filter((l) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.actorName.toLowerCase().includes(q) ||
      l.entityType.toLowerCase().includes(q) ||
      (l.ipAddress || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Audit Log Immutabile (Garante Privacy & Art. 32 GDPR)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tracciamento cronologico di accessi, decifrature cartelle cliniche, consensi e fatture concatenato via SHA-256.
          </p>
        </div>

        {isChainIntact ? (
          <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-bold text-emerald-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Catena Hash SHA-256 Integra ({logs.length} record verificati)</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-2 text-xs font-bold text-red-800">
            <ShieldAlert className="w-4 h-4 text-red-600" />
            <span>Anomalia rilevata nella catena crittografica dei log</span>
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtra per azione (es. CLINICAL, LOGIN, INVOICE), operatore o IP..."
            className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <span className="text-xs font-semibold text-slate-500">
          Eventi visualizzati: {filtered.length}
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Data e Ora</th>
                <th className="py-3 px-4">Operatore & Ruolo</th>
                <th className="py-3 px-4">Evento Tracciato</th>
                <th className="py-3 px-4">Entità / Risorsa</th>
                <th className="py-3 px-4">Indirizzo IP</th>
                <th className="py-3 px-4">Sigillo Crittografico SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-600">
                    {new Date(log.createdAt).toLocaleString("it-IT")}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{log.actorName}</p>
                    <p className="text-[11px] text-slate-500">{log.userRole || "-"}</p>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                        log.action.includes("FAILED") || log.action.includes("BLOCKED")
                          ? "bg-red-50 text-red-700 border border-red-200"
                          : log.action.includes("CLINICAL")
                          ? "bg-purple-50 text-purple-700 border border-purple-200"
                          : "bg-slate-100 text-slate-800"
                      }`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <span>{log.entityType}</span>
                    {log.entityId && (
                      <span className="block font-mono text-[10px] text-slate-400 truncate max-w-[140px]">
                        {log.entityId}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-500">
                    {log.ipAddress || "-"}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                      <Link2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          log.chainValid ? "text-emerald-600" : "text-red-600"
                        }`}
                      />
                      <span title={log.recordHash}>
                        {log.recordHash.slice(0, 16)}…
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
