import Link from "next/link";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { canWrite } from "@/lib/roles";
import { employeeScopeWhere } from "@/lib/scope";
import { getWeekStart, getWeekDays } from "@/lib/dates";
import { computeWorkedHours } from "@/lib/hours";
import { getTodayMealStatus } from "@/lib/meal-rules";
import { PageHeader, Card, Badge, EmptyState } from "@/components/ui";
import { ClockWidget } from "@/components/clock-widget";
import { JustifyForm } from "./justify-form";
import { LocationButton } from "./location-button";
import { PicagensTabs } from "./tabs";
import { reviewJustification } from "./actions";
import { ManualEntryButton } from "./manual-entry-button";
import type { Prisma } from "@prisma/client";
import { Fingerprint } from "lucide-react";
import { formatDateTime } from "@/lib/format";

const TYPE_LABELS: Record<string, string> = {
  CLOCK_IN: "Entrada",
  CLOCK_OUT: "Saída",
  BREAK_START: "Início Refeição",
  BREAK_END: "Fim Refeição",
};

const TERMINAL_LABELS: Record<string, string> = {
  BIOMETRIC: "Terminal biométrico",
  RFID: "Cartão/RFID",
  PIN: "PIN",
  MOBILE: "Aplicação móvel",
  OTHER: "Outro terminal",
};

const DEVIATION_LABELS: Record<string, string> = {
  LATE: "Atraso",
  EARLY_LEAVE: "Saída antecipada",
  OVERTIME: "Hora extra",
};

const JUSTIFICATION_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendente",
  APPROVED: "Aprovada",
  REJECTED: "Rejeitada",
};

type TimeClockEntryWithEmployee = Prisma.TimeClockEntryGetPayload<{
  include: { employee: true };
}>;

type DailyRow = {
  employeeId: string;
  employeeName: string;
  date: string;
  entrada: string;
  refeicao: string;
  saida: string;
  origem: string;
  deviations: { label: string; status: string | null }[];
  justificacoes: string[];
};

const TIMEZONE = "Europe/Lisbon";

function formatTimeOnly(date: Date): string {
  return date.toLocaleTimeString("pt-PT", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" });
}

function formatDateOnly(date: Date): string {
  return date.toLocaleDateString("pt-PT", { timeZone: TIMEZONE });
}

function buildDailyRows(entries: TimeClockEntryWithEmployee[]): DailyRow[] {
  const groups = new Map<string, TimeClockEntryWithEmployee[]>();
  for (const entry of entries) {
    const key = `${entry.employeeId}__${formatDateOnly(entry.timestamp)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(entry);
  }

  return Array.from(groups.values())
    .map((dayEntries) => {
      const sorted = [...dayEntries].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      const byType = (type: string) => sorted.find((e) => e.type === type);
      const first = sorted[0];
      const breakStart = byType("BREAK_START");
      const breakEnd = byType("BREAK_END");
      const refeicao =
        breakStart && breakEnd
          ? `${formatTimeOnly(breakStart.timestamp)}–${formatTimeOnly(breakEnd.timestamp)}`
          : breakStart
            ? `${formatTimeOnly(breakStart.timestamp)}–`
            : "—";

      return {
        employeeId: first.employeeId,
        employeeName: `${first.employee.firstName} ${first.employee.lastName}`,
        date: formatDateOnly(first.timestamp),
        entrada: byType("CLOCK_IN") ? formatTimeOnly(byType("CLOCK_IN")!.timestamp) : "—",
        refeicao,
        saida: byType("CLOCK_OUT") ? formatTimeOnly(byType("CLOCK_OUT")!.timestamp) : "—",
        origem: first.terminalType ? (TERMINAL_LABELS[first.terminalType] ?? first.terminalType) : "—",
        deviations: sorted
          .filter((e) => e.hasDeviation)
          .map((e) => ({
            label: e.deviationType ? (DEVIATION_LABELS[e.deviationType] ?? e.deviationType) : "Desvio",
            status: e.justificationStatus,
          })),
        justificacoes: sorted.filter((e) => e.justification).map((e) => e.justification!),
      };
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName) || b.date.localeCompare(a.date));
}

export default async function PicagensPage({
  searchParams,
}: {
  searchParams: Promise<{ onlyDeviations?: string }>;
}) {
  const params = await searchParams;
  const onlyDeviations = params.onlyDeviations === "1";
  const user = await requireUser();
  const canEdit = canWrite(user.roles, "picagens");
  const scope = await employeeScopeWhere(user);

  const myEntries = user.employeeId
    ? await prisma.timeClockEntry.findMany({
        where: { employeeId: user.employeeId },
        orderBy: { timestamp: "desc" },
        take: 15,
      })
    : [];

  let mealStatus = null;
  if (user.employeeId) {
    const employee = await prisma.employee.findUnique({
      where: { id: user.employeeId },
      select: { weeklyHours: true },
    });
    mealStatus = await getTodayMealStatus(user.employeeId, employee?.weeklyHours ?? 40);
  }

  const weekStart = getWeekStart();
  const weekDays = getWeekDays(weekStart);
  const weekEnd = weekDays[6];
  weekEnd.setHours(23, 59, 59, 999);

  let deviationQueue: TimeClockEntryWithEmployee[] = [];
  let weeklyReport: { name: string; worked: number; contracted: number }[] = [];
  let dailyRows: DailyRow[] = [];

  if (canEdit) {
    const scopedEmployees = await prisma.employee.findMany({ where: scope });
    const scopedIds = scopedEmployees.map((e) => e.id);

    deviationQueue = await prisma.timeClockEntry.findMany({
      where: {
        employeeId: { in: scopedIds },
        hasDeviation: true,
        justificationStatus: { in: ["PENDING"] },
      },
      include: { employee: true },
      orderBy: { timestamp: "desc" },
      take: 30,
    });

    const weekEntries = await prisma.timeClockEntry.findMany({
      where: { employeeId: { in: scopedIds }, timestamp: { gte: weekStart, lte: weekEnd } },
    });

    weeklyReport = scopedEmployees.map((e) => {
      const entries = weekEntries.filter((en) => en.employeeId === e.id);
      return {
        name: `${e.firstName} ${e.lastName}`,
        worked: computeWorkedHours(entries),
        contracted: e.weeklyHours,
      };
    });

    // "Últimos 7 dias" tal como no design — não só o dia de hoje — para o
    // registo mostrar o histórico recente de entradas/saídas e desvios.
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const recentEntries = await prisma.timeClockEntry.findMany({
      where: { employeeId: { in: scopedIds }, timestamp: { gte: sevenDaysAgo, lte: todayEnd } },
      include: { employee: true },
      orderBy: { timestamp: "asc" },
    });

    dailyRows = buildDailyRows(recentEntries);
  }

  const scopedEmployeesForManualEntry = canEdit
    ? (await prisma.employee.findMany({ where: scope, select: { id: true, firstName: true, lastName: true } })).map(
        (e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` })
      )
    : [];

  const deviationsInWindow = dailyRows.reduce((sum, row) => sum + row.deviations.length, 0);
  const visibleRows = onlyDeviations ? dailyRows.filter((row) => row.deviations.length > 0) : dailyRows;

  const clockCard = user.employeeId && (
    <Card className="mb-6">
      <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">Relógio de Ponto</h2>
      {mealStatus && <ClockWidget status={mealStatus} />}

      <div className="mt-6">
        <h3 className="mb-2 text-xs font-semibold uppercase text-stone-500 dark:text-stone-400">
          Registos recentes
        </h3>
        {myEntries.length === 0 ? (
          <EmptyState message="Sem registos ainda." />
        ) : (
          <ul className="divide-y divide-stone-100 text-sm dark:divide-stone-800">
            {myEntries.map((entry) => (
              <li key={entry.id} className="py-2">
                <div className="flex items-center justify-between">
                  <span>
                    {TYPE_LABELS[entry.type]} — {formatDateTime(entry.timestamp)}
                    {entry.terminalType && entry.terminalType !== "WEB" && (
                      <span className="ml-1.5 text-xs text-stone-400 dark:text-stone-500">
                        ({TERMINAL_LABELS[entry.terminalType] ?? entry.terminalType})
                      </span>
                    )}
                  </span>
                  {entry.hasDeviation && (
                    <Badge color={entry.justificationStatus === "APPROVED" ? "green" : entry.justificationStatus === "REJECTED" ? "red" : "amber"}>
                      {entry.deviationType ? (DEVIATION_LABELS[entry.deviationType] ?? entry.deviationType) : "Desvio"} ·{" "}
                      {entry.justificationStatus
                        ? (JUSTIFICATION_STATUS_LABELS[entry.justificationStatus] ?? entry.justificationStatus)
                        : "Pendente"}
                    </Badge>
                  )}
                </div>
                {entry.latitude != null && entry.longitude != null && (
                  <div className="mt-1">
                    <LocationButton latitude={entry.latitude} longitude={entry.longitude} accuracy={entry.locationAccuracy} />
                  </div>
                )}
                {entry.hasDeviation && !entry.justification && <JustifyForm entryId={entry.id} />}
                {entry.justification && (
                  <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                    Justificação: {entry.justification}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );

  return (
    <div>
      <PageHeader
        icon={Fingerprint}
        title="Picagens"
        description="Registos de entrada e saída, desvios face à escala e terminais."
        action={canEdit ? <ManualEntryButton employees={scopedEmployeesForManualEntry} /> : undefined}
      />

      <PicagensTabs showTerminais={canEdit} />

      {canEdit && (
        <>
          <Card className="mb-6">
            <div className="mb-3 flex flex-wrap items-center gap-2.5">
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  deviationsInWindow > 0
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                    : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400"
                }`}
              >
                {deviationsInWindow} desvios nos últimos 7 dias
              </span>
              <Link
                href={onlyDeviations ? "/picagens" : "/picagens?onlyDeviations=1"}
                className="text-xs font-medium text-violet-700 hover:underline dark:text-violet-400"
              >
                {onlyDeviations ? "Ver todos" : "Ver só desvios"}
              </Link>
            </div>
            {visibleRows.length === 0 ? (
              <EmptyState message="Sem registos de ponto no período." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-stone-200 bg-stone-50/60 text-xs uppercase tracking-wide text-stone-500 dark:text-stone-400 dark:border-stone-800">
                    <tr>
                      <th className="py-2">Colaborador</th>
                      <th className="py-2">Data</th>
                      <th className="py-2">Entrada</th>
                      <th className="py-2">Refeição</th>
                      <th className="py-2">Saída</th>
                      <th className="py-2">Origem</th>
                      <th className="py-2">Desvio</th>
                      <th className="py-2">Justificação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {visibleRows.map((row) => (
                      <tr key={`${row.employeeId}-${row.date}`}>
                        <td className="py-2">{row.employeeName}</td>
                        <td className="py-2">{row.date}</td>
                        <td className="py-2">{row.entrada}</td>
                        <td className="py-2">{row.refeicao}</td>
                        <td className="py-2">{row.saida}</td>
                        <td className="py-2">{row.origem}</td>
                        <td className="py-2">
                          {row.deviations.length === 0 ? (
                            "—"
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {row.deviations.map((d, i) => (
                                <Badge
                                  key={i}
                                  color={d.status === "APPROVED" ? "green" : d.status === "REJECTED" ? "red" : "amber"}
                                >
                                  {d.label}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2">
                          {row.justificacoes.length === 0 ? "—" : row.justificacoes.join("; ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {clockCard}

          <Card className="mb-6">
            <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">
              Desvios por Aprovar
            </h2>
            {deviationQueue.length === 0 ? (
              <EmptyState message="Sem desvios pendentes de aprovação." />
            ) : (
              <ul className="divide-y divide-stone-100 text-sm dark:divide-stone-800">
                {deviationQueue.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium">
                        {entry.employee.firstName} {entry.employee.lastName}
                      </span>{" "}
                      — {TYPE_LABELS[entry.type]} ·{" "}
                      <Badge color="amber">
                        {entry.deviationType ? (DEVIATION_LABELS[entry.deviationType] ?? entry.deviationType) : "Desvio"}
                      </Badge>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {formatDateTime(entry.timestamp)} —{" "}
                        {entry.justification ?? "sem justificação"}
                      </p>
                      {entry.latitude != null && entry.longitude != null && (
                        <LocationButton
                          latitude={entry.latitude}
                          longitude={entry.longitude}
                          accuracy={entry.locationAccuracy}
                        />
                      )}
                    </div>
                    <div className="flex gap-2">
                      <form action={reviewJustification.bind(null, entry.id, "APPROVED")}>
                        <button type="submit" className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700">
                          Aprovar
                        </button>
                      </form>
                      <form action={reviewJustification.bind(null, entry.id, "REJECTED")}>
                        <button type="submit" className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700">
                          Rejeitar
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">
              Relatório Semanal de Assiduidade
              {weeklyReport.length > 25 && (
                <span className="ml-2 font-normal text-stone-400 dark:text-stone-500">
                  · primeiros 25 de {weeklyReport.length}, ver{" "}
                  <Link href="/relatorios?report=horas_realizadas" className="text-violet-700 hover:underline dark:text-violet-400">
                    relatório completo
                  </Link>
                </span>
              )}
            </h2>
            {weeklyReport.length === 0 ? (
              <EmptyState message="Sem dados para esta semana." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="border-b border-stone-200 bg-stone-50/60 text-xs uppercase tracking-wide text-stone-500 dark:text-stone-400 dark:border-stone-800">
                    <tr>
                      <th className="py-2">Colaborador</th>
                      <th className="py-2">Horas trabalhadas</th>
                      <th className="py-2">Horas contratuais</th>
                      <th className="py-2">Banco de horas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {weeklyReport.slice(0, 25).map((r, i) => {
                      const diff = r.worked - r.contracted;
                      return (
                        <tr key={i}>
                          <td className="py-2">{r.name}</td>
                          <td className="py-2">{r.worked.toFixed(1)}h</td>
                          <td className="py-2">{r.contracted.toFixed(1)}h</td>
                          <td className="py-2">
                            <Badge color={diff >= 0 ? "green" : "red"}>
                              {diff >= 0 ? "+" : ""}
                              {diff.toFixed(1)}h
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {!canEdit && clockCard}

      {!user.employeeId && !canEdit && (
        <EmptyState message="Não existe uma ficha de colaborador associada à sua conta." />
      )}
    </div>
  );
}
