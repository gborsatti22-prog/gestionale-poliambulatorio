import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import AuditLogViewer, { AuditLogRow } from "@/components/AuditLogViewer";

export const instant = false;

export default async function AuditPage() {
  const session = await getSession();
  if (!session || !session.twoFactorVerified) {
    redirect("/");
  }

  // Carica in ordine cronologico crescente per verificare la catena SHA-256 dall'origine
  const rawLogs = await prisma.auditLog.findMany({
    where: { clinicId: session.clinicId },
    orderBy: { createdAt: "asc" },
    include: {
      user: { select: { firstName: true, lastName: true } },
    },
  });

  let isChainIntact = true;
  const verifiedRows: AuditLogRow[] = rawLogs.map((log, index) => {
    const expectedPrevHash =
      index === 0 ? "GENESIS_BLOCK" : rawLogs[index - 1].recordHash;
    const hashFormatOk = /^[0-9a-f]{64}$/.test(log.recordHash);
    const chainValid = log.prevHash === expectedPrevHash && hashFormatOk;
    if (!chainValid) {
      isChainIntact = false;
    }

    return {
      id: log.id,
      createdAt: log.createdAt.toISOString(),
      actorName: log.user
        ? `${log.user.firstName} ${log.user.lastName}`
        : "Sistema",
      userRole: log.userRole,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      ipAddress: log.ipAddress,
      prevHash: log.prevHash,
      recordHash: log.recordHash,
      chainValid,
    };
  });

  // Mostra i più recenti in alto mantenendo lo stato di verifica
  verifiedRows.reverse();

  return <AuditLogViewer logs={verifiedRows} isChainIntact={isChainIntact} />;
}
