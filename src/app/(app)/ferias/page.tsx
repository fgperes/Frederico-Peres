import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { canRead, canWrite } from "@/lib/roles";
import { employeeScopeWhere } from "@/lib/scope";
import {
  getOrCreateVacationBalance,
  computeHeadcount,
  effectiveStatus,
  toDateKey,
  getVacationHistory,
  getHolidayDatesForMunicipality,
} from "@/lib/vacation";
import { PageHeader, EmptyState } from "@/components/ui";
import { FeriasTabs } from "./tabs";
import { CalendarPanel } from "./calendar-panel";
import { VacationHeadcountCard } from "./headcount-card";
import { VacationHistoryTable } from "./history-table";
import { EmployeePicker } from "./employee-picker";
import type { DayMark } from "./calendar";
import { redirect } from "next/navigation";
import { Plane } from "lucide-react";

export default async function FeriasPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; employeeId?: string }>;
}) {
  const user = await requireUser();
  if (!canRead(user.roles, "ferias")) redirect("/dashboard");

  const params = await searchParams;
  const year = params.year ? parseInt(params.year, 10) : new Date().getFullYear();
  const canManage = canWrite(user.roles, "ferias");

  let targetEmployeeId: string | null = null;
  let isSelf = true;
  let pickerEmployees: { id: string; name: string; departmentId: string | null; teamId: string | null }[] = [];
  let pickerDepartments: { id: string; name: string }[] = [];
  let pickerTeams: { id: string; name: string; departmentId: string }[] = [];

  if (canManage) {
    const scope = await employeeScopeWhere(user);
    const [employees, departments, teams] = await Promise.all([
      prisma.employee.findMany({
        where: scope,
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        select: { id: true, firstName: true, lastName: true, departmentId: true, teamId: true },
      }),
      prisma.department.findMany({ orderBy: { name: "asc" } }),
      prisma.team.findMany({ orderBy: { name: "asc" } }),
    ]);
    pickerEmployees = employees.map((e) => ({
      id: e.id,
      name: `${e.firstName} ${e.lastName}`,
      departmentId: e.departmentId,
      teamId: e.teamId,
    }));
    pickerDepartments = departments.map((d) => ({ id: d.id, name: d.name }));
    pickerTeams = teams.map((t) => ({ id: t.id, name: t.name, departmentId: t.departmentId }));

    if (params.employeeId && employees.some((e) => e.id === params.employeeId)) {
      targetEmployeeId = params.employeeId;
    } else {
      // "O Meu Calendário" começa na própria ficha, tal como em Ausências —
      // só fica vazio quem gere não tem ficha de colaborador associada.
      targetEmployeeId = user.employeeId ?? null;
    }
    isSelf = targetEmployeeId === user.employeeId;
  } else {
    targetEmployeeId = user.employeeId ?? null;
    isSelf = true;
  }

  return (
    <div>
      <PageHeader
        icon={Plane}
        title="Férias"
        description={
          canManage
            ? "Marque dias de férias no calendário — o seu ou o de outro colaborador — e acompanhe o saldo do ano."
            : "Marque os seus dias de férias no calendário e acompanhe o saldo do ano."
        }
      />

      <FeriasTabs showTeamTabs={canManage} />

      {canManage && (
        <div className="mb-6">
          <EmployeePicker
            employees={pickerEmployees}
            departments={pickerDepartments}
            teams={pickerTeams}
            selectedId={targetEmployeeId ?? ""}
          />
        </div>
      )}

      {!targetEmployeeId ? (
        <EmptyState
          icon={Plane}
          message={
            canManage
              ? "Selecione um colaborador acima para ver o respetivo calendário de férias."
              : "Sem ficha de colaborador associada — não tem calendário próprio."
          }
        />
      ) : (
        <FeriasCalendar employeeId={targetEmployeeId} year={year} isSelf={isSelf} canManage={canManage} />
      )}
    </div>
  );
}

async function FeriasCalendar({
  employeeId,
  year,
  isSelf,
  canManage,
}: {
  employeeId: string;
  year: number;
  isSelf: boolean;
  canManage: boolean;
}) {
  // Ambiente sem o tipo de ausência "Férias" configurado (isVacation) —
  // acontece em bases de dados novas antes do seed de referência correr.
  // Mostra um aviso em vez de rebentar a página.
  const result = await getOrCreateVacationBalance(employeeId, year).catch(() => null);
  if (!result) {
    return (
      <EmptyState
        icon={Plane}
        message={'O tipo de ausência "Férias" ainda não está configurado neste ambiente. Peça ao Administrador do Sistema para o configurar.'}
      />
    );
  }
  const { type, balance } = result;
  const headcount = computeHeadcount(balance);
  const history = await getVacationHistory(employeeId);
  const employee = await prisma.employee.findUniqueOrThrow({
    where: { id: employeeId },
    select: { firstName: true, lastName: true, location: { select: { municipality: true } } },
  });
  const employeeName = `${employee.firstName} ${employee.lastName}`;

  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31);
  const [absences, holidayDates] = await Promise.all([
    prisma.absence.findMany({
      where: {
        employeeId,
        absenceTypeId: type.id,
        status: { in: ["PENDING", "APPROVED"] },
        startDate: { gte: yearStart, lte: yearEnd },
      },
    }),
    getHolidayDatesForMunicipality(yearStart, yearEnd, employee.location?.municipality ?? null),
  ]);

  const marks: Record<string, DayMark> = {};
  for (const a of absences) {
    const key = toDateKey(a.startDate);
    marks[key] = { status: effectiveStatus(a) };
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
        <CalendarPanel
          year={year}
          marks={marks}
          holidayDates={holidayDates}
          interactive
          employeeId={employeeId}
          employeeName={employeeName}
          isSelf={isSelf}
          headcount={headcount}
          planned={balance.plannedDays}
        />
      </div>
      <VacationHeadcountCard title={`Resumo de férias — ${year}`} headcount={headcount} />
      <VacationHistoryTable employeeId={employeeId} rows={history} canManage={canManage} />
    </div>
  );
}
