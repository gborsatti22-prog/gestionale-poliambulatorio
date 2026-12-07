import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import CollaboratoriManager from "@/components/CollaboratoriManager";

export const instant = false;

export default async function CollaboratoriPage() {
  const session = await getSession();
  if (!session || !session.twoFactorVerified) {
    redirect("/");
  }

  const [departments, staff] = await Promise.all([
    prisma.department.findMany({
      where: { clinicId: session.clinicId },
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: {
            members: true,
            machines: true,
          },
        },
      },
    }),
    prisma.user.findMany({
      where: { clinicId: session.clinicId, isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        totpEnabled: true,
        departments: {
          select: {
            department: {
              select: {
                id: true,
                name: true,
                color: true,
              },
            },
          },
        },
        serviceRates: {
          orderBy: { serviceName: "asc" },
          select: {
            id: true,
            serviceName: true,
            hourlyRateCents: true,
            defaultMinutes: true,
            isVatExempt: true,
          },
        },
      },
    }),
  ]);

  return (
    <CollaboratoriManager
      departments={departments}
      staff={staff}
      currentUserRole={session.role}
      currentUserId={session.userId}
    />
  );
}
