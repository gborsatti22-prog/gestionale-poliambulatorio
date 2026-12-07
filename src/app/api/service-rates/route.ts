import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";

const rateSchema = z.object({
  userId: z.string().uuid(),
  serviceName: z.string().min(2, "Inserisci il nome della prestazione"),
  hourlyRateEuro: z.number().nonnegative("La tariffa oraria non può essere negativa"),
  defaultMinutes: z.number().int().min(5).max(480),
  isVatExempt: z.boolean(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }
    if (session.role !== "CLINIC_ADMIN") {
      return NextResponse.json(
        { error: "Solo l'amministratore può modificare le parcelle." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = rateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati parcella non validi" },
        { status: 400 }
      );
    }

    const targetUser = await prisma.user.findFirst({
      where: { id: parsed.data.userId, clinicId: session.clinicId },
    });
    if (!targetUser) {
      return NextResponse.json({ error: "Collaboratore non trovato" }, { status: 404 });
    }

    const rate = await prisma.serviceRate.create({
      data: {
        userId: targetUser.id,
        serviceName: parsed.data.serviceName.trim(),
        hourlyRateCents: Math.round(parsed.data.hourlyRateEuro * 100),
        defaultMinutes: parsed.data.defaultMinutes,
        isVatExempt: parsed.data.isVatExempt,
      },
    });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "SERVICE_RATE_CREATED",
      entityType: "ServiceRate",
      entityId: rate.id,
      ipAddress,
    });

    return NextResponse.json({ rate });
  } catch (err) {
    console.error("Errore creazione parcella:", err);
    return NextResponse.json(
      { error: "Errore interno durante il salvataggio della parcella." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.twoFactorVerified || session.role !== "CLINIC_ADMIN") {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 403 });
    }

    const rateId = req.nextUrl.searchParams.get("id");
    if (!rateId) {
      return NextResponse.json({ error: "ID parcella mancante" }, { status: 400 });
    }

    const rate = await prisma.serviceRate.findFirst({
      where: {
        id: rateId,
        user: { clinicId: session.clinicId },
      },
    });

    if (!rate) {
      return NextResponse.json({ error: "Parcella non trovata" }, { status: 404 });
    }

    await prisma.serviceRate.delete({ where: { id: rate.id } });

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";

    await writeAuditLog({
      clinicId: session.clinicId,
      userId: session.userId,
      userRole: session.role,
      action: "SERVICE_RATE_DELETED",
      entityType: "ServiceRate",
      entityId: rate.id,
      ipAddress,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Errore eliminazione parcella:", err);
    return NextResponse.json(
      { error: "Impossibile eliminare la parcella (potrebbe essere collegata a visite)." },
      { status: 400 }
    );
  }
}
