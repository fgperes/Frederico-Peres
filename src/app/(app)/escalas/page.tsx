import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { canWrite } from "@/lib/roles";
import { employeeScopeWhere } from "@/lib/scope";
import {
  getWeekStart,
  getWeekDays,
  getMonthStart,
  getMonthDays,
  isoDate,
  WEEKDAY_LABELS,
  addWeeksIso,
  addMonthsIso,
} from "@/lib/dates";
import { PageHeader, Badge } from "@/components/ui";
import { SendScheduleButton } from "./send-schedule-button";
import { GenerateToolbar } from "./generate-toolbar";
import { ScheduleGrid } from "./schedule-grid";
import { MonthYearPicker } from "./month-year-picker";
import { ScheduleFilterPanel } from "./schedule-filter-panel";
import { EscalasNavPills } from "./escalas-nav-pills";
import { ScheduleAlertsBanner } from "./schedule-alerts-banner";
import { FullscreenSection } from "./fullscreen-section";
import type { ShiftTemplateOption } from "./shift-modal";
import { findScheduleAlerts } from "@/lib/schedule-alerts";
import { computeCoverage } from "@/lib/schedule-coverage";
import { SchedulePdfButton, type SchedulePdfRow } from "@/components/schedule-pdf-button";
import { getDocumentBranding } from "@/lib/document-branding";
import { getHolidaysInRange, isHolidayForMunicipality } from "@/lib/holidays";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CollapsibleLegend } from "./collapsible-legend";
import { PrintScheduleButton } from "./print-schedule-button";
import { PeriodSummary } from "./period-summary";
import { EmployeeQuickSearch } from "./employee-quick-search";
import { PeriodDateJump } from "./period-date-jump";

// Os filtros aceitam vários valores por campo — quando só há um valor
// selecionado o Next.js entrega uma string simples (não um array de um
// elemento), por isso é preciso normalizar sempre para array.
function toArray(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function buildFilterQuery(departmentIds: string[], teamIds: string[], employeeIds: string[]): string {
  const usp = new URLSearchParams();
  for (const id of departmentIds) usp.append("departmentId", id);
  for (const id of teamIds) usp.append("teamId", id);
  for (const id of employeeIds) usp.append("employeeId", id);
  return usp.toString();
}

export default async function EscalasPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    week?: string;
    month?: string;
    departmentId?: string | string[];
    teamId?: string | string[];
    employeeId?: string | string[];
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const canEdit = canWrite(user.roles, "horarios");
  const scope = await employeeScopeWhere(user);
  const view = params.view === "month" ? "month" : "week";

  const filterDepartmentIds = toArray(params.departmentId);
  const filterTeamIds = toArray(params.teamId);
  const filterEmployeeIds = toArray(params.employeeId);

  const employeeWhere: Prisma.EmployeeWhereInput = {
    AND: [
      scope,
      { status: "ACTIVE" },
      filterDepartmentIds.length > 0 ? { departmentId: { in: filterDepartmentIds } } : {},
      filterTeamIds.length > 0 ? { teamId: { in: filterTeamIds } } : {},
      filterEmployeeIds.length > 0 ? { id: { in: filterEmployeeIds } } : {},
    ],
  };

  const [employeesRaw, allEmployees, departments, teams, branding, shiftTemplates] = await Promise.all([
    prisma.employee.findMany({
      where: employeeWhere,
      include: {
        user: { select: { avatarKey: true, avatarImage: true } },
        location: { select: { municipality: true } },
      },
      orderBy: [{ lastName: "asc" }],
    }),
    // Lista completa (só com o âmbito de acesso, sem os filtros aplicados)
    // para o seletor de filtros poder escolher entre todos, não só entre
    // os que já correspondem ao filtro atual.
    prisma.employee.findMany({
      where: { AND: [scope, { status: "ACTIVE" }] },
      select: { id: true, firstName: true, lastName: true, departmentId: true, teamId: true },
      orderBy: [{ firstName: "asc" }],
    }),
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.team.findMany({ orderBy: { name: "asc" } }),
    getDocumentBranding(),
    prisma.shiftTemplate.findMany({
      select: { id: true, name: true, startTime: true, endTime: true, color: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const employees = employeesRaw.map((e) => ({ ...e, municipality: e.location?.municipality ?? null }));
  const employeeIds = employees.map((e) => e.id);

  const filterQuery = buildFilterQuery(filterDepartmentIds, filterTeamIds, filterEmployeeIds);

  const periodStartDate = view === "month" ? getMonthStart(params.month) : getWeekStart(params.week);
  const periodEndDate =
    view === "month" ? getMonthDays(periodStartDate).at(-1)! : getWeekDays(periodStartDate)[6];
  const periodFromIso = isoDate(periodStartDate);
  const periodToIso = isoDate(periodEndDate);
  const periodLabel =
    view === "month"
      ? periodStartDate.toLocaleDateString("pt-PT", { month: "long", year: "numeric" })
      : `${periodStartDate.toLocaleDateString("pt-PT")} a ${periodEndDate.toLocaleDateString("pt-PT")}`;

  const viewData =
    view === "week"
      ? await loadWeekView({
          params,
          filterQuery,
          employees,
          employeeIds,
          departments,
          teams,
          canEdit,
          branding,
          shiftTemplates,
        })
      : await loadMonthView({
          params,
          filterQuery,
          employees,
          employeeIds,
          departments,
          teams,
          canEdit,
          branding,
          shiftTemplates,
        });

  const description = `${periodLabel} · ${filterSubtitle(filterDepartmentIds, filterTeamIds, departments, teams)} · ${viewData.shiftCounts.draft} turnos em rascunho, ${viewData.shiftCounts.published} publicados`;

  return (
    <div>
      <PageHeader title="Escalas" description={description} />

      {/* Tal como no design: primeiro "Gerar para" + ações (sem cartão),
          depois De/Até + filtro + pesquisa + exportação + legenda, dentro de
          um cartão. Período anterior/seguinte, o estado do período e "Enviar
          aos colaboradores" (que o design não mostra) ficam discretos nesta
          mesma barra, em vez de uma linha só sua. */}
      {canEdit && (
        <GenerateToolbar
          departments={departments.map((d) => ({ id: d.id, name: d.name }))}
          teams={teams.map((t) => ({ id: t.id, name: t.name, departmentId: t.departmentId }))}
          employees={employees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}`, departmentId: e.departmentId, teamId: e.teamId }))}
          defaultFrom={periodFromIso}
          defaultTo={periodToIso}
        />
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-center gap-2">{viewData.periodControls}</div>
        <PeriodDateJump
          view={view}
          fromIso={periodFromIso}
          toIso={periodToIso}
          basePath="/escalas"
          filterQuery={filterQuery}
        />
        <ScheduleFilterPanel
          departments={departments}
          teams={teams}
          employees={allEmployees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}`, departmentId: e.departmentId, teamId: e.teamId }))}
          initialDepartmentIds={filterDepartmentIds}
          initialTeamIds={filterTeamIds}
          initialEmployeeIds={filterEmployeeIds}
          basePath="/escalas"
          view={view}
          week={params.week}
          month={params.month}
        />
        <EmployeeQuickSearch
          employees={allEmployees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }))}
          basePath="/escalas"
          view={view}
          week={params.week}
          month={params.month}
          filterQuery={filterQuery}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {viewData.topBarExtra}
          <StatusLegend />
          {viewData.sendButton}
          <EscalasNavPills active={view} filterQuery={filterQuery} />
        </div>
      </div>

      {viewData.body}
    </div>
  );
}

function PeriodNav({
  prevHref,
  nextHref,
  todayHref,
  label,
}: {
  prevHref: string;
  nextHref: string;
  todayHref: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <Link
        href={prevHref}
        prefetch={false}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-300 text-stone-600 hover:bg-white dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
      >
        <ChevronLeft size={15} />
      </Link>
      <Link
        href={todayHref}
        prefetch={false}
        className="rounded-full border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-white dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
      >
        Hoje
      </Link>
      <span className="min-w-[180px] px-2 text-center text-sm font-semibold capitalize text-stone-800 dark:text-stone-200">
        {label}
      </span>
      <Link
        href={nextHref}
        prefetch={false}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-300 text-stone-600 hover:bg-white dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
      >
        <ChevronRight size={15} />
      </Link>
    </div>
  );
}

// Resumo do estado dos turnos visíveis no período — espelha o badge do
// módulo de referência (rascunho/publicado) junto à navegação de período.
function PeriodStatusBadge({ shifts }: { shifts: { status: string }[] }) {
  if (shifts.length === 0) return null;
  const hasDraft = shifts.some((s) => s.status === "DRAFT");
  const hasPublished = shifts.some((s) => s.status === "PUBLISHED");
  if (hasDraft) return <Badge color="amber">rascunho</Badge>;
  if (hasPublished) return <Badge color="green">publicado</Badge>;
  return null;
}

function LegendSwatch({ bg, text, border, dashed, label }: { bg: string; text: string; border?: string; dashed?: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className="h-4 w-7 rounded"
        style={{ backgroundColor: bg, border: `1.5px ${dashed ? "dashed" : "solid"} ${border ?? bg}` }}
      />
      <span style={{ color: text === "#ffffff" ? undefined : text }}>{label}</span>
    </span>
  );
}

function StatusLegend() {
  return (
    <CollapsibleLegend>
      <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 dark:text-stone-300">
        <LegendSwatch bg="#7c3aed" text="#ffffff" label="manhã, publicado" />
        <LegendSwatch bg="rgba(124,58,237,0.14)" text="#7c3aed" border="rgba(124,58,237,0.5)" dashed label="manhã, rascunho" />
        <LegendSwatch bg="#2563eb" text="#ffffff" label="tarde, publicado" />
        <LegendSwatch bg="rgba(37,99,235,0.14)" text="#2563eb" border="rgba(37,99,235,0.5)" dashed label="tarde, rascunho" />
        <LegendSwatch bg="#fef3c7" text="#92400e" border="#f59e0b" label="turno com alerta (*)" />
        <LegendSwatch bg="#e11d48" text="#ffffff" label="alterado após publicação" />
        <LegendSwatch bg="#cffafe" text="#155e75" label="férias" />
        <LegendSwatch bg="#ffe4e6" text="#9f1239" label="baixa" />
        <LegendSwatch bg="#fce7f3" text="#9d174d" label="formação" />
        <LegendSwatch bg="#e7e5e4" text="#44403c" label="outra ausência" />
        <LegendSwatch bg="#fef3c7" text="#92400e" label="feriado" />
        <span className="flex items-center gap-1.5 text-stone-400 dark:text-stone-500">
          <span className="h-4 w-7 rounded border border-stone-300 bg-white dark:border-stone-700 dark:bg-stone-900" />
          Folga
        </span>
      </div>
    </CollapsibleLegend>
  );
}

type Branding = { clientCompanyName: string | null; clientCompanyLogo: string | null };

// Férias/ausências aprovadas dos colaboradores visíveis, para os dias
// mostrados na grelha — o gerador de escalas já não cria turno nesses dias
// (ver generateSchedulesForEmployees), isto só torna essa exclusão visível.
async function loadAbsencesForDays(employeeIds: string[], days: Date[]) {
  if (employeeIds.length === 0 || days.length === 0) return [];

  const rangeStart = days[0];
  const rangeEnd = days[days.length - 1];
  const absences = await prisma.absence.findMany({
    where: {
      employeeId: { in: employeeIds },
      status: "APPROVED",
      startDate: { lte: rangeEnd },
      endDate: { gte: rangeStart },
    },
    include: { absenceType: { select: { name: true, isVacation: true } } },
  });

  const entries: { employeeId: string; date: Date; label: string; isVacation: boolean }[] = [];
  for (const a of absences) {
    for (const day of days) {
      if (a.startDate <= day && a.endDate >= day) {
        entries.push({
          employeeId: a.employeeId,
          date: day,
          label: a.absenceType.name,
          isVacation: a.absenceType.isVacation,
        });
      }
    }
  }
  return entries;
}

// Medicina do trabalho agendada (ainda não fechada) dos colaboradores
// visíveis, para os dias mostrados na grelha — ver "Medicina do Trabalho"
// no requisito: a marcação deve "passar para a escala".
async function loadWorkMedicineForDays(employeeIds: string[], days: Date[]) {
  if (employeeIds.length === 0 || days.length === 0) return [];

  const rangeStart = days[0];
  const rangeEndExclusive = new Date(days[days.length - 1]);
  rangeEndExclusive.setDate(rangeEndExclusive.getDate() + 1);
  const appointments = await prisma.workMedicineAppointment.findMany({
    where: {
      employeeId: { in: employeeIds },
      status: { not: "FECHADA" },
      scheduledAt: { gte: rangeStart, lt: rangeEndExclusive },
    },
    select: { employeeId: true, scheduledAt: true },
  });

  return appointments.map((a) => ({
    employeeId: a.employeeId,
    date: a.scheduledAt,
    time: a.scheduledAt.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" }),
  }));
}

// Feriados (nacionais para todos; regionais só para quem trabalha num local
// do concelho abrangido) para os dias mostrados — devolvidos no mesmo
// formato de `loadAbsencesForDays` para serem fundidos com ausências reais
// e reaproveitarem a mesma grelha/PDF. Devolve também o conjunto de datas
// com feriado nacional (aplicam-se a todos, por isso dá para realçar o
// cabeçalho da coluna inteira).
async function loadHolidaysForDays(
  employees: { id: string; municipality: string | null }[],
  days: Date[]
): Promise<{
  entries: { employeeId: string; date: Date; label: string; isVacation: boolean; isHoliday: boolean }[];
  nationalDates: Map<string, string>;
}> {
  if (employees.length === 0 || days.length === 0) return { entries: [], nationalDates: new Map() };

  const holidays = await getHolidaysInRange(days[0], days[days.length - 1]);
  if (holidays.length === 0) return { entries: [], nationalDates: new Map() };

  const byDateKey = new Map<string, typeof holidays>();
  for (const h of holidays) {
    const key = isoDate(h.date);
    if (!byDateKey.has(key)) byDateKey.set(key, []);
    byDateKey.get(key)!.push(h);
  }

  const nationalDates = new Map<string, string>();
  for (const h of holidays) {
    if (h.scope === "NATIONAL") nationalDates.set(isoDate(h.date), h.description);
  }

  const entries: { employeeId: string; date: Date; label: string; isVacation: boolean; isHoliday: boolean }[] = [];
  for (const day of days) {
    const dayHolidays = byDateKey.get(isoDate(day));
    if (!dayHolidays) continue;
    for (const employee of employees) {
      const match = dayHolidays.find((h) => isHolidayForMunicipality(h, employee.municipality));
      if (match) {
        entries.push({ employeeId: employee.id, date: day, label: match.description, isVacation: false, isHoliday: true });
      }
    }
  }

  return { entries, nationalDates };
}

// Alertas (descanso/sobreposição/excesso de horas/dias seguidos) e
// cobertura prevista para os turnos já carregados — partilhado entre as
// vistas de semana e de mês.
async function loadAlertsAndCoverage(
  employeeIds: string[],
  employees: { id: string; firstName: string; lastName: string }[],
  shifts: {
    employeeId: string;
    date: Date;
    startTime: string;
    endTime: string;
    shiftTemplate?: { breakMins: number } | null;
  }[],
  days: Date[],
  departmentId: string | null | undefined
) {
  const contracts =
    employeeIds.length > 0
      ? await prisma.employeeContract.findMany({
          where: { employeeId: { in: employeeIds }, status: "ACTIVE" },
          include: { contractProfile: { select: { weeklyHours: true } } },
        })
      : [];
  const weeklyContractHoursByEmployee = new Map<string, number>();
  for (const c of contracts) {
    if (!weeklyContractHoursByEmployee.has(c.employeeId)) {
      weeklyContractHoursByEmployee.set(c.employeeId, c.contractProfile.weeklyHours);
    }
  }

  const alerts = findScheduleAlerts(shifts, employees, weeklyContractHoursByEmployee);
  const alertCells = new Set<string>();
  for (const a of alerts) {
    for (const d of a.dates) alertCells.add(`${a.employeeId}_${d}`);
  }

  const employeesByDay = new Map<string, Set<string>>();
  for (const s of shifts) {
    const dayIso = isoDate(s.date);
    const set = employeesByDay.get(dayIso) ?? new Set<string>();
    set.add(s.employeeId);
    employeesByDay.set(dayIso, set);
  }
  const shiftsByDay = new Map([...employeesByDay.entries()].map(([k, v]) => [k, v.size] as const));
  const coverage = await computeCoverage(days, departmentId, shiftsByDay);

  return { alerts, alertCells, coverage };
}

function filterSubtitle(
  departmentIds: string[],
  teamIds: string[],
  departments: { id: string; name: string }[],
  teams: { id: string; name: string }[]
): string {
  const deptNames = departmentIds.map((id) => departments.find((d) => d.id === id)?.name).filter(Boolean);
  const teamNames = teamIds.map((id) => teams.find((t) => t.id === id)?.name).filter(Boolean);
  return [...deptNames, ...teamNames].join(" / ") || "Todos os departamentos";
}

// Sigla curta para o PDF do horário (a afixar) — "FO" para folga, "FE" para
// férias, "F" para feriado, e 3 letras maiúsculas para outros tipos de
// ausência (ex.: "Baixa Médica" -> "BAI"). Qualquer dia sem turno nem
// ausência é folga — não fica em branco.
function pdfCellLabel(
  employeeId: string,
  day: Date,
  shifts: { employeeId: string; date: Date; startTime: string; endTime: string }[],
  absences: { employeeId: string; date: Date; label: string; isVacation: boolean; isHoliday?: boolean }[]
): string {
  const dayIso = isoDate(day);
  const shift = shifts.find((s) => s.employeeId === employeeId && isoDate(s.date) === dayIso);
  if (shift) return `${shift.startTime}-${shift.endTime}`;
  const absence = absences.find((a) => a.employeeId === employeeId && isoDate(a.date) === dayIso);
  if (absence) {
    if (absence.isHoliday) return "F";
    if (absence.isVacation) return "FE";
    return absence.label.slice(0, 3).toUpperCase();
  }
  return "FO";
}

async function loadWeekView({
  params,
  filterQuery,
  employees,
  employeeIds,
  departments,
  teams,
  canEdit,
  branding,
  shiftTemplates,
}: {
  params: { week?: string; departmentId?: string | string[]; teamId?: string | string[] };
  filterQuery: string;
  employees: {
    id: string;
    firstName: string;
    lastName: string;
    employeeNumber: string | null;
    weeklyHours: number;
    municipality: string | null;
  }[];
  employeeIds: string[];
  departments: { id: string; name: string }[];
  teams: { id: string; name: string }[];
  canEdit: boolean;
  branding: Branding;
  shiftTemplates: ShiftTemplateOption[];
}) {
  const filterDepartmentIds = toArray(params.departmentId);
  const filterTeamIds = toArray(params.teamId);
  const weekStart = getWeekStart(params.week);
  const weekStartIso = isoDate(weekStart);
  const days = getWeekDays(weekStart);
  const prevWeek = addWeeksIso(weekStartIso, -1);
  const nextWeek = addWeeksIso(weekStartIso, 1);
  const weekLabel = `${weekStart.toLocaleDateString("pt-PT")} a ${days[6].toLocaleDateString("pt-PT")}`;

  const [shifts, absences, holidays, workMedicine] = await Promise.all([
    prisma.shift.findMany({
      where: { employeeId: { in: employeeIds }, date: { in: days } },
      include: { shiftTemplate: { select: { name: true, color: true, breakMins: true } } },
    }),
    loadAbsencesForDays(employeeIds, days),
    loadHolidaysForDays(employees, days),
    loadWorkMedicineForDays(employeeIds, days),
  ]);
  const mergedAbsences = [...holidays.entries, ...absences];
  const { alerts, alertCells, coverage } = await loadAlertsAndCoverage(
    employeeIds,
    employees,
    shifts,
    days,
    filterDepartmentIds.length === 1 ? filterDepartmentIds[0] : null
  );

  const pdfRows: SchedulePdfRow[] = employees.map((e) => ({
    employeeName: `${e.firstName} ${e.lastName}`,
    employeeNumber: e.employeeNumber,
    cells: days.map((d) => pdfCellLabel(e.id, d, shifts, mergedAbsences)),
  }));

  const topBarExtra = (
    <>
      <PrintScheduleButton />
      <SchedulePdfButton
        title={`Escala semanal — ${weekLabel}`}
        subtitle={filterSubtitle(filterDepartmentIds, filterTeamIds, departments, teams)}
        weekDayLabels={WEEKDAY_LABELS}
        rows={pdfRows}
        clientCompanyName={branding.clientCompanyName}
        clientCompanyLogo={branding.clientCompanyLogo}
      />
    </>
  );

  const periodControls = (
    <>
      <PeriodNav
        prevHref={`/escalas?view=week&week=${prevWeek}&${filterQuery}`}
        nextHref={`/escalas?view=week&week=${nextWeek}&${filterQuery}`}
        todayHref={`/escalas?view=week&${filterQuery}`}
        label={`Semana de ${weekLabel}`}
      />
      <PeriodStatusBadge shifts={shifts} />
    </>
  );

  const sendButton = canEdit ? <SendScheduleButton employeeIds={employeeIds} weekLabel={weekLabel} /> : null;

  const body = (
    <>
      <ScheduleAlertsBanner alerts={alerts} />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <FullscreenSection>
            <ScheduleGrid
              employees={employees}
              days={days}
              shifts={shifts}
              absences={absences}
              holidayEntries={holidays.entries}
              holidayDates={holidays.nationalDates}
              shiftTemplates={shiftTemplates}
              alertCells={alertCells}
              coverage={coverage ?? undefined}
              canEdit={canEdit}
              workMedicine={workMedicine}
            />
          </FullscreenSection>
        </div>
        <PeriodSummary shifts={shifts} />
      </div>
    </>
  );

  return {
    topBarExtra,
    periodControls,
    sendButton,
    body,
    shiftCounts: {
      draft: shifts.filter((s) => s.status === "DRAFT").length,
      published: shifts.filter((s) => s.status === "PUBLISHED").length,
    },
  };
}

async function loadMonthView({
  params,
  filterQuery,
  employees,
  employeeIds,
  departments,
  teams,
  canEdit,
  branding,
  shiftTemplates,
}: {
  params: { month?: string; departmentId?: string | string[]; teamId?: string | string[] };
  filterQuery: string;
  employees: {
    id: string;
    firstName: string;
    lastName: string;
    employeeNumber: string | null;
    weeklyHours: number;
    municipality: string | null;
  }[];
  employeeIds: string[];
  departments: { id: string; name: string }[];
  teams: { id: string; name: string }[];
  canEdit: boolean;
  branding: Branding;
  shiftTemplates: ShiftTemplateOption[];
}) {
  const filterDepartmentIds = toArray(params.departmentId);
  const filterTeamIds = toArray(params.teamId);
  const monthStart = getMonthStart(params.month);
  const monthStartIso = isoDate(monthStart);
  const days = getMonthDays(monthStart);
  const prevMonth = addMonthsIso(monthStartIso, -1);
  const nextMonth = addMonthsIso(monthStartIso, 1);
  const monthLabel = monthStart.toLocaleDateString("pt-PT", { month: "long", year: "numeric" });

  const [shifts, absences, holidays, workMedicine] = await Promise.all([
    prisma.shift.findMany({
      where: { employeeId: { in: employeeIds }, date: { gte: days[0], lte: days[days.length - 1] } },
      include: { shiftTemplate: { select: { name: true, color: true, breakMins: true } } },
    }),
    loadAbsencesForDays(employeeIds, days),
    loadHolidaysForDays(employees, days),
    loadWorkMedicineForDays(employeeIds, days),
  ]);
  const mergedAbsences = [...holidays.entries, ...absences];
  const { alerts, alertCells, coverage } = await loadAlertsAndCoverage(
    employeeIds,
    employees,
    shifts,
    days,
    filterDepartmentIds.length === 1 ? filterDepartmentIds[0] : null
  );

  // Sem o nome do dia da semana no cabeçalho do PDF — com 28-31 colunas
  // numa página, "segunda, 14/09" por coluna não cabe de forma legível.
  const dayLabels = days.map((d) => d.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit" }));
  const pdfRows: SchedulePdfRow[] = employees.map((e) => ({
    employeeName: `${e.firstName} ${e.lastName}`,
    employeeNumber: e.employeeNumber,
    cells: days.map((d) => pdfCellLabel(e.id, d, shifts, mergedAbsences)),
  }));

  const topBarExtra = (
    <>
      <PrintScheduleButton />
      <SchedulePdfButton
        title={`Escala mensal — ${monthLabel}`}
        subtitle={filterSubtitle(filterDepartmentIds, filterTeamIds, departments, teams)}
        weekDayLabels={dayLabels}
        rows={pdfRows}
        clientCompanyName={branding.clientCompanyName}
        clientCompanyLogo={branding.clientCompanyLogo}
      />
    </>
  );

  const periodControls = (
    <>
      <PeriodNav
        prevHref={`/escalas?view=month&month=${prevMonth}&${filterQuery}`}
        nextHref={`/escalas?view=month&month=${nextMonth}&${filterQuery}`}
        todayHref={`/escalas?view=month&${filterQuery}`}
        label={monthLabel}
      />
      <MonthYearPicker year={monthStart.getFullYear()} month={monthStart.getMonth()} filterQuery={filterQuery} />
      <PeriodStatusBadge shifts={shifts} />
    </>
  );

  const sendButton = canEdit ? <SendScheduleButton employeeIds={employeeIds} weekLabel={monthLabel} /> : null;

  const body = (
    <>
      <ScheduleAlertsBanner alerts={alerts} />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <FullscreenSection>
            <ScheduleGrid
              employees={employees}
              days={days}
              shifts={shifts}
              absences={absences}
              holidayEntries={holidays.entries}
              holidayDates={holidays.nationalDates}
              shiftTemplates={shiftTemplates}
              alertCells={alertCells}
              coverage={coverage ?? undefined}
              canEdit={canEdit}
              workMedicine={workMedicine}
            />
          </FullscreenSection>
        </div>
        <PeriodSummary shifts={shifts} />
      </div>
    </>
  );

  return {
    topBarExtra,
    periodControls,
    sendButton,
    body,
    shiftCounts: {
      draft: shifts.filter((s) => s.status === "DRAFT").length,
      published: shifts.filter((s) => s.status === "PUBLISHED").length,
    },
  };
}
