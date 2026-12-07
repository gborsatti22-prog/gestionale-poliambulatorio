import crypto from "node:crypto";
import { prisma } from "./prisma";

interface AuditInput {
  clinicId: string;
  userId?: string | null;
  userRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
}

export async function writeAuditLog(input: AuditInput) {
  const lastLog = await prisma.auditLog.findFirst({
    where: { clinicId: input.clinicId },
    orderBy: { createdAt: "desc" },
    select: { recordHash: true },
  });

  const prevHash = lastLog?.recordHash ?? "GENESIS_BLOCK";
  const timestamp = new Date().toISOString();
  const payload = JSON.stringify({
    prevHash,
    clinicId: input.clinicId,
    userId: input.userId ?? null,
    userRole: input.userRole ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    timestamp,
  });

  const recordHash = crypto
    .createHash("sha256")
    .update(payload)
    .digest("hex");

  return prisma.auditLog.create({
    data: {
      clinicId: input.clinicId,
      userId: input.userId ?? null,
      userRole: input.userRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      ipAddress: input.ipAddress ?? null,
      prevHash,
      recordHash,
    },
  });
}
