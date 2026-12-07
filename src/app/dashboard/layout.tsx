import IdleSessionGuard from "@/components/IdleSessionGuard";
import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Calendar,
  Users,
  Cpu,
  FileText,
  Receipt,
  History,
  ShieldCheck,
  LayoutDashboard,
} from "lucide-react";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import LogoutButton from "@/components/LogoutButton";

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session || !session.twoFactorVerified) {
    redirect("/");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    include: { clinic: true },
  });

  if (!user) {
    redirect("/");
  }

  const navItems = [
    { href: "/dashboard", label: "Panoramica", icon: LayoutDashboard },
    { href: "/dashboard/calendario", label: "Calendario Reparti", icon: Calendar },
    { href: "/dashboard/collaboratori", label: "Collaboratori & Parcelle", icon: Users },
    { href: "/dashboard/macchinari", label: "Macchinari", icon: Cpu },
    { href: "/dashboard/pazienti", label: "Storico Pazienti", icon: FileText },
    { href: "/dashboard/fatturazione", label: "Fatturazione & STS", icon: Receipt },
    { href: "/dashboard/audit", label: "Audit Log GDPR", icon: History },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar fissa ottimizzata per Desktop */}
      <aside className="w-68 bg-slate-900 text-white flex flex-col justify-between shrink-0">
        <div>
          <div className="p-6 border-b border-slate-800">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              <span>2FA Attiva • GDPR</span>
            </div>
            <h1 className="mt-2 font-bold text-lg leading-snug truncate">
              {user.clinic.name}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {user.firstName} {user.lastName} ({user.role})
            </p>
          </div>

          <nav className="p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition"
                >
                  <Icon className="w-4 h-4 text-blue-400" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800">
          <LogoutButton />
        </div>
      </aside>

      {/* Area principale desktop */}
      <main className="flex-1 p-8 overflow-y-auto"><IdleSessionGuard />
        {children}</main>
    </div>
  );
}
