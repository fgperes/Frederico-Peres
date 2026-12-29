import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { accessFor, canWrite } from "@/lib/roles";
import { employeeScopeWhere } from "@/lib/scope";
import { PageHeader, Card, StatCard, EmptyState } from "@/components/ui";
import { Banknote, Sliders, LayoutTemplate, ListPlus, Users, FileCheck2, Clock3, FileSpreadsheet, Download } from "lucide-react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { PayrollEmployeeTable } from "./payroll-employee-table";
import { EmployeeTreeFilter } from "@/components/employee-tree-filter";

function parseIdList(value: string | undefined): string[] {
  if (!value) return [];
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

const PAGE_SIZE = 25;

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string; employees?: string; page?: string }>;
}) {
  const user = await requireUser();

  if (accessFor(user.roles, "payroll") === "own") {
    if (user.employeeId) redirect(`/payroll/${user.employeeId}`);
    return <EmptyState message="Não existe uma ficha de colaborador associada à sua conta." />;
  }

  const params = await searchParams;
  const now = new Date();
  const year = Number(params.year ?? now.getFullYear());
  const month = Number(params.month ?? now.getMonth() + 1);
  const canEdit = canWrite(user.roles, "payroll");
  const page = Math.max(1, Number(params.page ?? 1));

  const scope = await employeeScopeWhere(user);
  const [departments, teams, allEmployees, payslips] = await Promise.all([
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.team.findMany({ orderBy: { name: "asc" } }),
    prisma.employee.findMany({
      where: { ...scope, status: "ACTIVE" },
      include: {
        user: { select: { avatarKey: true, avatarImage: true } },
      },
      orderBy: { firstName: "asc" },
    }),
    prisma.payslip.findMany({ where: { year, month } }),
  ]);
  const selectedEmployees = new Set(parseIdList(params.employees));
  const hasEmployeeFilter = selectedEmployees.size > 0;
  const employees = hasEmployeeFilter ? allEmployees.filter((e) => selectedEmployees.has(e.id)) : allEmployees;

  const payslipByEmployee = new Map(payslips.map((p) => [p.employeeId, p]));
  const generatedCount = employees.filter((e) => payslipByEmployee.has(e.id)).length;
  const pendingCount = employees.length - generatedCount;
  const netTotal = employees.reduce((sum, e) => sum + (payslipByEmployee.get(e.id)?.netTotal ?? 0), 0);

  const totalPages = Math.max(1, Math.ceil(employees.length / PAGE_SIZE));
  const pagedEmployees = employees.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  function pageHref(targetPage: number) {
    const qs = new URLSearchParams();
    qs.set("year", String(year));
    qs.set("month", String(month));
    if (hasEmployeeFilter) qs.set("employees", Array.from(selectedEmployees).join(","));
    qs.set("page", String(targetPage));
    return `/payroll?${qs.toString()}`;
  }

  return (
    <div>
      <PageHeader
        icon={Banknote}
        title="Payroll"
        description="Processamento salarial mensal — com base no horário, picagens e dados contratuais."
        action={
          canEdit ? (
            <a
              href="/api/templates/payroll-rubricas"
              className="flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              <Download size={14} /> Descarregar modelos
            </a>
          ) : undefined
        }
      />

      <Card className="mb-6">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium text-stone-900 dark:text-stone-100">Recibos gerados este mês</span>
          <span className="text-stone-500 dark:text-stone-400">
            {generatedCount} de {employees.length}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
          <div
            className="h-full rounded-full bg-violet-600"
            style={{ width: `${employees.length === 0 ? 0 : Math.round((generatedCount / employees.length) * 100)}%` }}
          />
        </div>
      </Card>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Colaboradores no âmbito" value={employees.length} icon={Users} accent="violet" />
        <StatCard label="Recibos gerados" value={generatedCount} icon={FileCheck2} accent="emerald" />
        <StatCard label="Por gerar" value={pendingCount} icon={Clock3} accent="amber" />
        <StatCard
          label="Total líquido do mês"
          value={`${netTotal.toFixed(2)} €`}
          icon={Banknote}
          accent="sky"
        />
      </div>

      {canEdit && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Link
            href="/payroll/rubricas"
            className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_1px_3px_rgba(28,25,23,0.06)] transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md dark:border-stone-800 dark:bg-stone-900 dark:shadow-none dark:hover:border-violet-700"
          >
            <ListPlus size={18} className="text-stone-500 dark:text-stone-400" />
            <div>
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">Rubricas</p>
              <p className="text-xs text-stone-500 dark:text-stone-400">Vencimentos e descontos</p>
            </div>
          </Link>
          <Link
            href="/payroll/layout"
            className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_1px_3px_rgba(28,25,23,0.06)] transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md dark:border-stone-800 dark:bg-stone-900 dark:shadow-none dark:hover:border-violet-700"
          >
            <LayoutTemplate size={18} className="text-stone-500 dark:text-stone-400" />
            <div>
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">Layout do Recibo</p>
              <p className="text-xs text-stone-500 dark:text-stone-400">Aspeto do PDF gerado</p>
            </div>
          </Link>
          <Link
            href="/payroll/pressupostos"
            className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_1px_3px_rgba(28,25,23,0.06)] transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md dark:border-stone-800 dark:bg-stone-900 dark:shadow-none dark:hover:border-violet-700"
          >
            <Sliders size={18} className="text-stone-500 dark:text-stone-400" />
            <div>
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">Pressupostos</p>
              <p className="text-xs text-stone-500 dark:text-stone-400">Taxas e parâmetros de cálculo</p>
            </div>
          </Link>
        </div>
      )}

      <Card className="mb-6">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">Mês</label>
            <select name="month" defaultValue={month} className="rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {new Date(2000, m - 1, 1).toLocaleDateString("pt-PT", { month: "long" })}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">Ano</label>
            <input
              name="year"
              type="number"
              defaultValue={year}
              className="w-24 rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
              Departamento / Equipa / Colaborador
            </label>
            <EmployeeTreeFilter
              departments={departments.map((d) => ({ id: d.id, name: d.name }))}
              teams={teams.map((t) => ({ id: t.id, name: t.name, departmentId: t.departmentId }))}
              employees={allEmployees.map((e) => ({
                id: e.id,
                name: `${e.firstName} ${e.lastName}`,
                departmentId: e.departmentId,
                teamId: e.teamId,
              }))}
              initialSelected={Array.from(selectedEmployees)}
            />
          </div>
          <button type="submit" className="rounded-md bg-stone-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-900">
            Aplicar
          </button>
          {hasEmployeeFilter && (
            <Link
              href={`/payroll?year=${year}&month=${month}`}
              className="text-xs text-stone-500 underline hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200"
            >
              Limpar filtro
            </Link>
          )}
          {canEdit && (
            <a
              href={`/api/payroll/export?year=${year}&month=${month}`}
              className="ml-auto flex items-center gap-1.5 rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 dark:text-stone-300 dark:border-stone-700"
            >
              <FileSpreadsheet size={14} /> Exportar período (Excel)
            </a>
          )}
        </form>
      </Card>

      <Card className="p-0">
        {employees.length === 0 ? (
          <div className="p-6">
            <EmptyState message="Sem colaboradores no seu âmbito." />
          </div>
        ) : (
          <>
            <PayrollEmployeeTable
              year={year}
              month={month}
              canEdit={canEdit}
              allMissingIds={employees.filter((e) => !payslipByEmployee.has(e.id)).map((e) => e.id)}
              employees={pagedEmployees.map((e) => {
                const payslip = payslipByEmployee.get(e.id);
                return {
                  id: e.id,
                  firstName: e.firstName,
                  lastName: e.lastName,
                  baseSalary: e.baseSalary ?? null,
                  hasPayslip: !!payslip,
                  netTotal: payslip?.netTotal ?? null,
                  avatarKey: e.user?.avatarKey,
                  avatarImage: e.user?.avatarImage,
                };
              })}
            />
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-stone-100 px-4 py-3 text-xs text-stone-500 dark:border-stone-800 dark:text-stone-400">
                <span>
                  Página {page} de {totalPages} · {employees.length} colaborador(es)
                </span>
                <div className="flex gap-3">
                  {page > 1 && (
                    <Link href={pageHref(page - 1)} className="font-medium text-violet-700 hover:underline dark:text-violet-400">
                      Anterior
                    </Link>
                  )}
                  {page < totalPages && (
                    <Link href={pageHref(page + 1)} className="font-medium text-violet-700 hover:underline dark:text-violet-400">
                      Seguinte
                    </Link>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
