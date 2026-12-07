"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { Lock, LogOut, ShieldAlert } from "lucide-react";

const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minuti
const WARNING_WINDOW_SECONDS = 60;

export default function IdleSessionGuard() {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [locking, setLocking] = useState(false);
  const lastActivityRef = useRef<number>(Date.now());

  const performLockout = useCallback(async () => {
    if (locking) return;
    setLocking(true);
    try {
      await fetch("/api/auth/idle-logout", { method: "POST" });
    } catch {
      // Ignora eventuali errori di rete e forza comunque il redirect
    } finally {
      window.location.href = "/";
    }
  }, [locking]);

  const resetActivity = useCallback(() => {
    const now = Date.now();
    if (now - lastActivityRef.current > 1500) {
      lastActivityRef.current = now;
      setSecondsLeft(null);
    }
  }, []);

  useEffect(() => {
    const events = ["mousemove", "mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((ev) =>
      window.addEventListener(ev, resetActivity, { passive: true })
    );

    const interval = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remainingMs = IDLE_TIMEOUT_MS - elapsed;

      if (remainingMs <= 0) {
        clearInterval(interval);
        performLockout();
      } else if (remainingMs <= WARNING_WINDOW_SECONDS * 1000) {
        setSecondsLeft(Math.ceil(remainingMs / 1000));
      } else {
        setSecondsLeft(null);
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetActivity));
      clearInterval(interval);
    };
  }, [resetActivity, performLockout]);

  return (
    <>
      {/* Pulsante rapido di blocco postazione (tutela GDPR su PC condivisi) */}
      <button
        type="button"
        onClick={performLockout}
        disabled={locking}
        title="Blocca immediatamente la sessione quando lasci la postazione"
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 hover:bg-slate-900 text-white border border-slate-700 px-3.5 py-2 text-xs font-semibold shadow-lg backdrop-blur-xs transition"
      >
        <Lock className="w-3.5 h-3.5 text-emerald-400" />
        <span>{locking ? "Blocco..." : "Blocca Postazione"}</span>
      </button>

      {/* Modale avviso scadenza sessione per inattività */}
      {secondsLeft !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-amber-300">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Blocco Automatico per Inattività
                </h3>
                <p className="text-xs text-slate-500">
                  Misura di sicurezza dati sanitari (Art. 32 GDPR)
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              Per proteggere le cartelle cliniche e i dati dei pazienti, la sessione verrà chiusa automaticamente tra{" "}
              <strong className="text-amber-700 font-mono text-sm">
                {secondsLeft}s
              </strong>
              .
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={performLockout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Esci Ora</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  lastActivityRef.current = Date.now();
                  setSecondsLeft(null);
                }}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 text-xs"
              >
                Resta Connesso
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
