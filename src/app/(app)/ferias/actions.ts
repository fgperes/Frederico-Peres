"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { canRead, canWrite } from "@/lib/roles";
import { employeeScopeWhere } from "@/lib/scope";
import { logAudit } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import {
  getOrCreateVacationBalance,
  getVacationType,
  computeFirstYearEntitlement,
  computeHeadcount,
  ensureVacationTask,
  resolveVacationTasksIfClear,
  isWeekday,
  isHolidayOnDate,
  toDateKey,
  groupIntoPeriods,
  CANCEL_REQUEST_MARKER,
  type VacationHistoryRow,
  type VacationDayRow,
} from "@/lib/vacation";

function revalidateFerias(employeeId?: string) {
  revalidatePath("/ferias");
  revalidatePath("/ferias/equipa");
  revalidatePath("/ferias/aprovacoes");
  if (employeeId) revalidatePath(`/colaboradores/${employeeId}/ferias`);
  revalidatePath("/", "layout");
}

// Confirma que o utilizador atual pode marcar/desmarcar férias na ficha de
// `targetEmployeeId`: a própria ficha (self-service) ou, tendo perfil de
// gestão (canWrite em "ferias"), qualquer colaborador dentro do seu âmbito.
async function assertCanActOn(
  targetEmployeeId: string,
  overrideUser?: Awaited<ReturnType<typeof requireUser>>
) {
  const user = overrideUser ?? (await requireUser());
  if (!canRead(user.roles, "ferias")) throw new Error("Sem permissão para o módulo de férias.");

  if (user.employeeId === targetEmployeeId) {
    return { user, isSelf: true };
  }

  if (!canWrite(user.roles, "ferias")) {
    throw new Error("Sem permissão para gerir férias de outro colaborador.");
  }
  const scope = await employeeScopeWhere(user);
  const target = await prisma.employee.findFirst({ where: { AND: [{ id: targetEmployeeId }, scope] } });
  if (!target) throw new Error("Colaborador fora do seu âmbito de gestão.");

  return { user, isSelf: false };
}

export type ToggleVacationDayState = { error?: string; success?: boolean };

// Marca/desmarca um único dia como férias. Comportamento depende de quem
// está a agir:
// - O próprio colaborador (self-service): novo pedido fica pendente de
//   aprovação; um dia já aprovado não é cancelado diretamente — fica
//   marcado como "pedido de cancelamento" até alguém com perfil de gestão
//   decidir. Não pode alterar dias já passados.
// - Um perfil de gestão a marcar férias a outro colaborador: já tem
//   autoridade para aprovar, por isso o dia fica logo aprovado/cancelado,
//   sem passar por um novo ciclo de aprovação; pode alterar dias passados
//   (ex.: corrigir o registo de férias já gozadas).
//
// Lógica extraída para ser reutilizável tanto pela versão de um só dia
// (usada pela modal "Marcar férias" dia a dia, por compatibilidade) como
// pela versão em lote (`toggleVacationDays`, usada pela modal para marcar
// vários dias de uma vez, ao estilo da criação de turnos em Escalas).
async function toggleOneVacationDay(
  targetEmployeeId: string,
  dateStr: string,
  overrideUser?: Awaited<ReturnType<typeof requireUser>>
): Promise<void> {
  const { user, isSelf } = await assertCanActOn(targetEmployeeId, overrideUser);

  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) throw new Error("Data inválida.");

  if (isSelf) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) throw new Error("Não é possível alterar férias em datas passadas.");
  }
  if (!isWeekday(date)) throw new Error("Só é possível marcar férias em dias úteis.");

  const employee = await prisma.employee.findUniqueOrThrow({
    where: { id: targetEmployeeId },
    include: { location: { select: { municipality: true } } },
  });
  const employeeName = `${employee.firstName} ${employee.lastName}`;
  const { type, balance } = await getOrCreateVacationBalance(targetEmployeeId, date.getFullYear());

  const existing = await prisma.absence.findFirst({
    where: { employeeId: targetEmployeeId, absenceTypeId: type.id, startDate: date, endDate: date },
  });

  // Dia com um pedido novo pendente: qualquer um dos dois cancela o pedido.
  if (existing?.status === "PENDING") {
    await prisma.absence.delete({ where: { id: existing.id } });
    await prisma.absenceBalance.update({
      where: { id: balance.id },
      data: { plannedDays: { decrement: 1 } },
    });
    await logAudit({ userId: user.id, action: "CANCEL", entity: "Absence", entityId: existing.id, details: "Férias" });
    await resolveVacationTasksIfClear(targetEmployeeId);
    return;
  }

  // Dia já aprovado, com um pedido de cancelamento já em curso.
  if (existing?.status === "APPROVED" && existing.reason === CANCEL_REQUEST_MARKER) {
    if (isSelf) {
      // O colaborador retira o seu próprio pedido de cancelamento.
      await prisma.absence.update({ where: { id: existing.id }, data: { reason: null } });
      await logAudit({
        userId: user.id,
        action: "CANCEL",
        entity: "Absence",
        entityId: existing.id,
        details: "Retirou pedido de cancelamento de férias aprovadas",
      });
      await resolveVacationTasksIfClear(targetEmployeeId);
    } else {
      // Perfil de gestão confirma o cancelamento diretamente.
      await prisma.absence.update({
        where: { id: existing.id },
        data: { status: "CANCELLED", reason: null, approvedById: user.id, decidedAt: new Date() },
      });
      await prisma.absenceBalance.update({
        where: { id: balance.id },
        data: { usedDays: { decrement: 1 } },
      });
      await logAudit({
        userId: user.id,
        action: "CANCEL",
        entity: "Absence",
        entityId: existing.id,
        details: `Confirmou cancelamento de férias de ${employeeName}`,
      });
      await resolveVacationTasksIfClear(targetEmployeeId);
    }
    return;
  }

  // Dia já aprovado, sem pedido de cancelamento em curso.
  if (existing?.status === "APPROVED") {
    if (isSelf) {
      // Fica a aguardar confirmação — não cancela de imediato.
      await prisma.absence.update({ where: { id: existing.id }, data: { reason: CANCEL_REQUEST_MARKER } });
      await logAudit({
        userId: user.id,
        action: "CREATE",
        entity: "Absence",
        entityId: existing.id,
        details: "Pediu cancelamento de férias aprovadas",
      });
      await ensureVacationTask(targetEmployeeId, employeeName, "CANCELLATION");
    } else {
      // Perfil de gestão cancela diretamente.
      await prisma.absence.update({
        where: { id: existing.id },
        data: { status: "CANCELLED", approvedById: user.id, decidedAt: new Date() },
      });
      await prisma.absenceBalance.update({
        where: { id: balance.id },
        data: { usedDays: { decrement: 1 } },
      });
      await logAudit({
        userId: user.id,
        action: "CANCEL",
        entity: "Absence",
        entityId: existing.id,
        details: `Cancelou férias de ${employeeName}`,
      });
    }
    return;
  }

  // Não existe pedido, ou existia mas foi rejeitado/cancelado — cria um novo.
  if (await isHolidayOnDate(date, employee.location?.municipality ?? null)) {
    throw new Error("Esse dia é feriado — não é possível marcar férias.");
  }

  // Dias com pedido de cancelamento pendente contam a favor do saldo
  // disponível (ainda não foram de facto cancelados — `usedDays` só desce
  // quando a aprovação acontece — mas vão libertar saldo em breve), para
  // permitir remarcar logo um dia equivalente no mesmo pedido: ex. desmarcar
  // dois dias aprovados e escolher dois novos, tudo junto para aprovação.
  const cancelPendingCount = await prisma.absence.count({
    where: {
      employeeId: targetEmployeeId,
      absenceTypeId: type.id,
      status: "APPROVED",
      reason: CANCEL_REQUEST_MARKER,
      startDate: { gte: new Date(date.getFullYear(), 0, 1), lte: new Date(date.getFullYear(), 11, 31) },
    },
  });
  const available =
    balance.entitledDays + balance.carryOverDays - balance.usedDays - balance.plannedDays + cancelPendingCount;
  if (available < 1) throw new Error("Sem dias de férias disponíveis para marcar.");

  if (existing) {
    await prisma.absence.delete({ where: { id: existing.id } });
  }

  if (isSelf) {
    const absence = await prisma.absence.create({
      data: {
        employeeId: targetEmployeeId,
        absenceTypeId: type.id,
        startDate: date,
        endDate: date,
        days: 1,
        status: "PENDING",
        requestedById: user.id,
      },
    });
    await prisma.absenceBalance.update({
      where: { id: balance.id },
      data: { plannedDays: { increment: 1 } },
    });
    await logAudit({ userId: user.id, action: "CREATE", entity: "Absence", entityId: absence.id, details: "Férias" });
    await ensureVacationTask(targetEmployeeId, employeeName, "REQUEST");
  } else {
    // Perfil de gestão marca diretamente como aprovado.
    const absence = await prisma.absence.create({
      data: {
        employeeId: targetEmployeeId,
        absenceTypeId: type.id,
        startDate: date,
        endDate: date,
        days: 1,
        status: "APPROVED",
        requestedById: user.id,
        approvedById: user.id,
        decidedAt: new Date(),
      },
    });
    await prisma.absenceBalance.update({
      where: { id: balance.id },
      data: { usedDays: { increment: 1 } },
    });
    await logAudit({
      userId: user.id,
      action: "CREATE",
      entity: "Absence",
      entityId: absence.id,
      details: `Marcou férias aprovadas para ${employeeName}`,
    });
  }
}

// Devolve { error } em vez de lançar exceção: em produção, a Next.js esconde
// a mensagem de qualquer erro lançado numa Server Action (só chega ao
// cliente um "digest" genérico) — devolver o erro como dado normal é a
// única forma de o colaborador ver a razão real da falha.
export async function toggleVacationDay(formData: FormData): Promise<ToggleVacationDayState> {
  try {
    const dateStr = String(formData.get("date") ?? "");
    const targetEmployeeId = String(formData.get("employeeId") ?? "");
    if (!targetEmployeeId) throw new Error("Colaborador não identificado.");

    await toggleOneVacationDay(targetEmployeeId, dateStr);
    revalidateFerias();
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao atualizar o calendário." };
  }
}

export type ToggleVacationDaysState = {
  error?: string;
  updated?: number;
  failed?: { date: string; error: string }[];
};

// Versão em lote de toggleOneVacationDay — marca/desmarca vários dias de
// uma vez (modal "Marcar férias", ao estilo da seleção de dias em Escalas).
// Processa um dia de cada vez e em sequência (não em paralelo) para que o
// saldo disponível seja sempre verificado com o valor já atualizado pelos
// dias anteriores do mesmo pedido; dias que falhem (ex.: fim de semana,
// saldo esgotado a meio da seleção) não interrompem os restantes — ficam
// reportados em `failed` para a modal mostrar um resumo.
//
// Dias que já têm um registo (desmarcar/pedir cancelamento) são sempre
// processados antes dos dias novos (criar pedido), independentemente da
// ordem em que foram clicados — assim, remarcar logo dois dias aprovados
// por dois novos (no mesmo pedido) já vê o crédito de saldo dos
// cancelamentos recém-criados (ver `cancelPendingCount` em
// toggleOneVacationDay), em vez de depender da ordem de seleção.
export async function toggleVacationDays(
  targetEmployeeId: string,
  dateIsos: string[],
  overrideUser?: Awaited<ReturnType<typeof requireUser>>
): Promise<ToggleVacationDaysState> {
  try {
    if (!targetEmployeeId) throw new Error("Colaborador não identificado.");
    if (dateIsos.length === 0) throw new Error("Selecione pelo menos um dia.");

    const type = await getVacationType();
    const existingRows = await prisma.absence.findMany({
      where: {
        employeeId: targetEmployeeId,
        absenceTypeId: type.id,
        startDate: { in: dateIsos.map((d) => new Date(`${d}T00:00:00`)) },
      },
      select: { startDate: true },
    });
    const existingKeys = new Set(existingRows.map((a) => toDateKey(a.startDate)));
    const orderedDateIsos = [...dateIsos].sort((a, b) => {
      const aHasExisting = existingKeys.has(a) ? 0 : 1;
      const bHasExisting = existingKeys.has(b) ? 0 : 1;
      return aHasExisting - bHasExisting;
    });

    let updated = 0;
    const failed: { date: string; error: string }[] = [];
    for (const dateStr of orderedDateIsos) {
      try {
        await toggleOneVacationDay(targetEmployeeId, dateStr, overrideUser);
        updated++;
      } catch (e) {
        failed.push({ date: dateStr, error: e instanceof Error ? e.message : "Erro." });
      }
    }

    revalidateFerias();
    return { updated, failed };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao atualizar o calendário." };
  }
}

// Aprova/rejeita em bloco um período (dias consecutivos do mesmo colaborador
// e do mesmo tipo): pode ser um pedido novo (status PENDING) ou um pedido de
// cancelamento de férias já aprovadas (status APPROVED + marcador).
export async function decideVacationPeriod(
  absenceIds: string[],
  decision: "APPROVED" | "REJECTED",
  formData: FormData
): Promise<{ error?: string }> {
  try {
    const user = await requireUser();
    if (!canWrite(user.roles, "ferias")) throw new Error("Sem permissão para aprovar férias.");

    const decisionNote = String(formData.get("decisionNote") ?? "").trim() || null;

    const absences = await prisma.absence.findMany({ where: { id: { in: absenceIds } } });
    if (absences.length === 0) throw new Error("Período não encontrado.");

    const requestRows = absences.filter((a) => a.status === "PENDING");
    const cancelRows = absences.filter((a) => a.status === "APPROVED" && a.reason === CANCEL_REQUEST_MARKER);

    if (requestRows.length > 0) {
      const employeeId = requestRows[0].employeeId;
      const byYear = new Map<number, number>();
      for (const a of requestRows) {
        const year = a.startDate.getFullYear();
        byYear.set(year, (byYear.get(year) ?? 0) + 1);
      }
      for (const [year, count] of byYear) {
        const { type, balance } = await getOrCreateVacationBalance(employeeId, year);
        if (decision === "APPROVED") {
          const projectedUsed = balance.usedDays + count;
          const totalAllowed = balance.entitledDays + balance.carryOverDays;
          if (projectedUsed > totalAllowed) {
            const cancelPendingCount = await prisma.absence.count({
              where: {
                employeeId,
                absenceTypeId: type.id,
                status: "APPROVED",
                reason: CANCEL_REQUEST_MARKER,
                startDate: { gte: new Date(year, 0, 1), lte: new Date(year, 11, 31) },
              },
            });
            if (cancelPendingCount > 0) {
              throw new Error(
                `Sem saldo para aprovar — aprove primeiro o(s) ${cancelPendingCount} pedido(s) de cancelamento pendente(s) deste colaborador para libertar saldo.`
              );
            }
            throw new Error("Sem saldo de férias suficiente para aprovar este pedido.");
          }
          await prisma.absenceBalance.update({
            where: { id: balance.id },
            data: { plannedDays: { decrement: count }, usedDays: { increment: count } },
          });
        } else {
          await prisma.absenceBalance.update({
            where: { id: balance.id },
            data: { plannedDays: { decrement: count } },
          });
        }
      }
      await prisma.absence.updateMany({
        where: { id: { in: requestRows.map((a) => a.id) } },
        data: { status: decision, approvedById: user.id, decidedAt: new Date(), decisionNote },
      });
      await logAudit({
        userId: user.id,
        action: decision === "APPROVED" ? "APPROVE" : "REJECT",
        entity: "Absence",
        details: `Férias (${requestRows.length} dia(s))`,
      });
      await resolveVacationTasksIfClear(employeeId);
      revalidateFerias();
      return {};
    }

    if (cancelRows.length > 0) {
      const employeeId = cancelRows[0].employeeId;
      if (decision === "APPROVED") {
        const byYear = new Map<number, number>();
        for (const a of cancelRows) {
          const year = a.startDate.getFullYear();
          byYear.set(year, (byYear.get(year) ?? 0) + 1);
        }
        for (const [year, count] of byYear) {
          const { balance } = await getOrCreateVacationBalance(employeeId, year);
          await prisma.absenceBalance.update({
            where: { id: balance.id },
            data: { usedDays: { decrement: count } },
          });
        }
        await prisma.absence.updateMany({
          where: { id: { in: cancelRows.map((a) => a.id) } },
          data: { status: "CANCELLED", reason: null, approvedById: user.id, decidedAt: new Date(), decisionNote },
        });
        await logAudit({
          userId: user.id,
          action: "CANCEL",
          entity: "Absence",
          details: `Confirmou cancelamento de férias (${cancelRows.length} dia(s))`,
        });
      } else {
        // Rejeita o pedido de cancelamento — as férias mantêm-se aprovadas.
        await prisma.absence.updateMany({
          where: { id: { in: cancelRows.map((a) => a.id) } },
          data: { reason: null },
        });
        await logAudit({
          userId: user.id,
          action: "REJECT",
          entity: "Absence",
          details: `Rejeitou pedido de cancelamento de férias (${cancelRows.length} dia(s))`,
        });
      }
      await resolveVacationTasksIfClear(employeeId);
      revalidateFerias();
      return {};
    }

    throw new Error("Este período já foi decidido.");
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não foi possível decidir o período." };
  }
}

// "Aprovar tudo" — aprova todos os períodos de férias pendentes (pedidos
// novos e pedidos de cancelamento) no âmbito do utilizador atual, chamando
// decideVacationPeriod período a período, tal como a aprovação individual
// em /ferias/aprovacoes: mesmas permissões, mesmas validações de saldo, e
// um período que falhe (ex.: sem saldo) não impede os restantes.
export async function approveAllVacationPeriods(): Promise<{
  error?: string;
  approved: number;
  failed: { label: string; error: string }[];
}> {
  const user = await requireUser();
  if (!canWrite(user.roles, "ferias")) {
    return { error: "Sem permissão para aprovar férias.", approved: 0, failed: [] };
  }

  const scope = await employeeScopeWhere(user);
  const scopedEmployees = await prisma.employee.findMany({
    where: scope,
    select: { id: true, firstName: true, lastName: true },
  });
  const scopedIds = scopedEmployees.map((e) => e.id);
  const nameOf = new Map(scopedEmployees.map((e) => [e.id, `${e.firstName} ${e.lastName}`]));

  const type = await getVacationType().catch(() => null);
  if (!type) return { approved: 0, failed: [] };

  const pendingAbsences = await prisma.absence.findMany({
    where: {
      employeeId: { in: scopedIds },
      absenceTypeId: type.id,
      OR: [{ status: "PENDING" }, { status: "APPROVED", reason: CANCEL_REQUEST_MARKER }],
    },
    orderBy: { startDate: "asc" },
  });

  const rows: VacationDayRow[] = pendingAbsences.map((a) => ({
    id: a.id,
    employeeId: a.employeeId,
    employeeName: nameOf.get(a.employeeId) ?? "Colaborador",
    date: a.startDate,
    status: a.status,
    reason: a.reason,
  }));
  const periods = groupIntoPeriods(rows);

  let approved = 0;
  const failed: { label: string; error: string }[] = [];
  const emptyFormData = new FormData();
  for (const period of periods) {
    const result = await decideVacationPeriod(period.absenceIds, "APPROVED", emptyFormData);
    const label = `${period.employeeName} — ${period.startDate.toLocaleDateString("pt-PT")}`;
    if (result.error) {
      failed.push({ label, error: result.error });
    } else {
      approved++;
    }
  }

  revalidateFerias();
  return { approved, failed };
}

// RH edita o total de dias de férias do ano de um colaborador. Só o total é
// editável — os dias gozados, aprovados e por gozar são sempre calculados
// a partir do planeamento real (pedidos de férias) no módulo de Férias, e
// nunca ajustáveis diretamente aqui. A transição do ano anterior mantém-se
// como está; só o direito do próprio ano absorve a diferença.
export async function updateVacationBalance(
  employeeId: string,
  year: number,
  formData: FormData
): Promise<{ error?: string }> {
  try {
    const user = await requireUser();
    if (!canWrite(user.roles, "ferias")) throw new Error("Sem permissão para editar saldos de férias.");

    const totalDays = Number(formData.get("totalDays") ?? 22);
    if (!Number.isFinite(totalDays) || totalDays < 0) throw new Error("Total de dias inválido.");

    const { balance } = await getOrCreateVacationBalance(employeeId, year);
    const entitledDays = totalDays - balance.carryOverDays;
    if (entitledDays < 0) {
      throw new Error(
        `O total não pode ser inferior aos ${balance.carryOverDays} dia(s) transitado(s) do ano anterior.`
      );
    }

    await prisma.absenceBalance.update({
      where: { id: balance.id },
      data: { entitledDays },
    });

    await logAudit({
      userId: user.id,
      action: "UPDATE",
      entity: "AbsenceBalance",
      entityId: balance.id,
      details: `Férias ${year}: total ajustado para ${totalDays} dia(s)`,
    });

    revalidateFerias();
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não foi possível atualizar o saldo." };
  }
}

// Recalcula, para todos os colaboradores com data de admissão preenchida, o
// direito a férias do ano de admissão (2 dias por mês completo, com o teto
// legal de 20 dias) — corrige saldos criados antes desta regra existir, sem
// tocar em dias já marcados/aprovados nem na transição de anos anteriores.
export type RecalculateHireYearState = { error?: string; updated?: number; skipped?: number };

export async function recalculateHireYearEntitlements(): Promise<RecalculateHireYearState> {
  try {
    const user = await requireUser();
    if (!canWrite(user.roles, "ferias")) throw new Error("Sem permissão para recalcular saldos de férias.");

    const type = await getVacationType();
    const employees = await prisma.employee.findMany({
      where: { hireDate: { not: null } },
      select: { id: true, hireDate: true },
    });

    let updated = 0;
    let skipped = 0;

    for (const employee of employees) {
      const hireDate = employee.hireDate!;
      const hireYear = hireDate.getFullYear();
      const balance = await prisma.absenceBalance.findUnique({
        where: { employeeId_absenceTypeId_year: { employeeId: employee.id, absenceTypeId: type.id, year: hireYear } },
      });
      if (!balance) {
        skipped++;
        continue;
      }
      const entitledDays = computeFirstYearEntitlement(hireDate);
      if (balance.entitledDays === entitledDays) {
        skipped++;
        continue;
      }
      await prisma.absenceBalance.update({ where: { id: balance.id }, data: { entitledDays } });
      updated++;
    }

    await logAudit({
      userId: user.id,
      action: "UPDATE",
      entity: "AbsenceBalance",
      details: `Recalculou saldos do ano de admissão: ${updated} atualizado(s), ${skipped} sem alteração`,
    });

    revalidateFerias();
    return { updated, skipped };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Ocorreu um erro ao recalcular." };
  }
}

// Cria explicitamente o contingente de férias de um colaborador para um
// dado ano (por defeito só é criado de forma implícita ao navegar para esse
// ano em Férias/Equipa) — usado no botão "Criar contingente do ano
// seguinte" na ficha do colaborador. O direito é calculado com a mesma
// regra de sempre (pro-rata no ano de admissão, senão o valor por defeito).
export type CreateVacationBalanceState = { error?: string; row?: VacationHistoryRow };

export async function createVacationBalanceForYear(
  employeeId: string,
  year: number
): Promise<CreateVacationBalanceState> {
  try {
    const user = await requireUser();
    if (!canWrite(user.roles, "ferias")) throw new Error("Sem permissão para criar contingentes de férias.");

    const scope = await employeeScopeWhere(user);
    const employee = await prisma.employee.findFirst({ where: { AND: [{ id: employeeId }, scope] } });
    if (!employee) throw new Error("Colaborador fora do seu âmbito de gestão.");

    const { balance } = await getOrCreateVacationBalance(employeeId, year);
    await logAudit({
      userId: user.id,
      action: "CREATE",
      entity: "AbsenceBalance",
      entityId: balance.id,
      details: `Criou contingente de férias de ${employee.firstName} ${employee.lastName} para ${year}`,
    });

    revalidateFerias(employeeId);
    return { row: { year, ...computeHeadcount(balance) } };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Ocorreu um erro ao criar o contingente." };
  }
}
