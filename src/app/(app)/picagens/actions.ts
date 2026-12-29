"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { canWrite } from "@/lib/roles";
import { logAudit } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { recordTimeClockEntry } from "@/lib/timeclock";

export type GeoCoords = {
  latitude: number;
  longitude: number;
  accuracy?: number;
};

// PI-01: registo de picagem via browser, autenticado por colaborador.
// Georreferenciação (opcional): se o browser fornecer a posição, é
// associada ao registo para validação de local de picagem.
export async function clockAction(
  type: "CLOCK_IN" | "CLOCK_OUT" | "BREAK_START" | "BREAK_END",
  coords?: GeoCoords | null,
  terminalType: "WEB" | "MOBILE" = "WEB",
  overrideUser?: Awaited<ReturnType<typeof requireUser>>
) {
  const user = overrideUser ?? (await requireUser());
  if (!user.employeeId) throw new Error("Utilizador sem ficha de colaborador associada.");

  const now = new Date();

  // PI-02: comparar automaticamente com o horário planeado (feito dentro de
  // recordTimeClockEntry, partilhado com o webhook de terminais físicos).
  const entry = await recordTimeClockEntry({
    employeeId: user.employeeId,
    type,
    timestamp: now,
    terminalType,
    coords,
  });

  await logAudit({
    userId: user.id,
    action: "CLOCK",
    entity: "TimeClockEntry",
    entityId: entry.id,
    details: coords ? `${type} (com localização)` : type,
  });

  revalidatePath("/picagens");
  revalidatePath("/", "layout");
}

// Colaborador dispensa o lembrete de pausa de refeição em falta — a tarefa
// já criada para o gestor de RH/supervisor mantém-se, só o aviso pessoal
// deixa de aparecer para o resto do dia.
export async function dismissMealReminder(shiftId: string) {
  const user = await requireUser();
  await prisma.shift.updateMany({
    where: { id: shiftId, employeeId: user.employeeId ?? undefined },
    data: { mealAlertDismissedAt: new Date() },
  });
  revalidatePath("/picagens");
  revalidatePath("/", "layout");
}

// PI-03: colaborador submete justificação para picagem em falta/incorreta.
export async function submitJustification(
  entryId: string,
  formData: FormData,
  overrideUser?: Awaited<ReturnType<typeof requireUser>>
) {
  const user = overrideUser ?? (await requireUser());
  const justification = String(formData.get("justification") ?? "").trim();
  if (!justification) throw new Error("Indique uma justificação.");

  const entry = await prisma.timeClockEntry.findUniqueOrThrow({ where: { id: entryId } });
  if (entry.employeeId !== user.employeeId && !canWrite(user.roles, "picagens")) {
    throw new Error("Sem permissão.");
  }

  await prisma.timeClockEntry.update({
    where: { id: entryId },
    data: { justification, justificationStatus: "PENDING" },
  });

  await logAudit({ userId: user.id, action: "JUSTIFY", entity: "TimeClockEntry", entityId: entryId });
  revalidatePath("/picagens");
}

// PI-04: gestor aprova ou rejeita justificações de picagem.
export async function reviewJustification(entryId: string, status: "APPROVED" | "REJECTED") {
  const user = await requireUser();
  if (!canWrite(user.roles, "picagens")) throw new Error("Sem permissão para rever picagens.");

  const entry = await prisma.timeClockEntry.update({
    where: { id: entryId },
    data: { justificationStatus: status, reviewedById: user.id },
  });

  await logAudit({
    userId: user.id,
    action: status === "APPROVED" ? "APPROVE" : "REJECT",
    entity: "TimeClockEntry",
    entityId: entry.id,
  });

  revalidatePath("/picagens");
}

export type ManualEntryState = { error?: string; success?: boolean };

// "Correção manual" do design: um gestor/RH insere um registo de ponto em
// falta (ou corrige um esquecimento) diretamente, sem passar pelo terminal/
// app do colaborador — usa o mesmo classificador de desvios dos outros
// canais, marcado com terminalType "OTHER" para se distinguir na origem.
export async function createManualEntryAction(
  _prev: ManualEntryState,
  formData: FormData
): Promise<ManualEntryState> {
  const user = await requireUser();
  if (!canWrite(user.roles, "picagens")) throw new Error("Sem permissão para corrigir picagens.");

  const employeeId = String(formData.get("employeeId") ?? "");
  const type = String(formData.get("type") ?? "") as "CLOCK_IN" | "CLOCK_OUT" | "BREAK_START" | "BREAK_END";
  const dateStr = String(formData.get("date") ?? "");
  const timeStr = String(formData.get("time") ?? "");
  if (!employeeId || !type || !dateStr || !timeStr) {
    return { error: "Preencha colaborador, tipo, data e hora." };
  }

  const timestamp = new Date(`${dateStr}T${timeStr}:00`);
  if (Number.isNaN(timestamp.getTime())) {
    return { error: "Data/hora inválida." };
  }

  const entry = await recordTimeClockEntry({
    employeeId,
    type,
    timestamp,
    terminalType: "OTHER",
  });

  await logAudit({
    userId: user.id,
    action: "CREATE",
    entity: "TimeClockEntry",
    entityId: entry.id,
    details: `Correção manual — ${type}`,
  });

  revalidatePath("/picagens");
  return { success: true };
}
