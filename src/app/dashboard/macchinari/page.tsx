import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import MacchinariManager from "@/components/MacchinariManager";

export const instant = false;

export default async function MacchinariPage() {
  const session = await getSession();
  if (!session || !session.twoFactorVerified) {
    redirect("/");
  }

  const [machines, departments] = await Promise.all([
    prisma.machine.findMany({
      where: { clinicId: session.clinicId },
      orderBy: { name: "asc" },
      include: {
        departments: {
          include: {
            department: {
              select: {
                id: true,
                name: true,
                color: true,
              },
            },
          },
        },
      },
    }),
    prisma.department.findMany({
      where: { clinicId: session.clinicId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
      },
    }),
  ]);

  return (
    <MacchinariManager
      machines={machines}
      departments={departments}
      currentUserRole={session.role}
    />
  );
}
