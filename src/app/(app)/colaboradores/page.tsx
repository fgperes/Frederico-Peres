import Link from "next/link";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { employeeScopeWhere, hasOrgWideOrTeamScope } from "@/lib/scope";
import { canWrite } from "@/lib/roles";
import { PageHeader, StatCard, LinkButton, Card } from "@/components/ui";
import { SaveBanner } from "@/components/save-banner";
import { EmployeesTable } from "./employees-table";
import { DepartmentFilterSelect } from "./department-filter-select";
import type { Prisma } from "@prisma/client";
import { Users, UserCheck, UserPlus, ShieldOff } from "lucide-react";

function pageHref(
  params: { q?: string; departmentId?: string; status?: string },
  page: number
): string {
  const usp = new URLSearchParams();
  if (params.q) usp.set("q", params.q);
  if (params.departmentId) usp.set("departmentId", params.departmentId);
  if (params.status) usp.set("status", params.status);
  usp.set("page", String(page));
  return usp.toString();
}

const STATUS_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "ACTIVE", label: "Ativo" },
  { value: "INACTIVE", label: "Inativo" },
] as const;

export default async function ColaboradoresPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; departmentId?: string; status?: string; saved?: string; page?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const PAGE_SIZE = 25;
  const page = Math.max(1, Number(params.page) || 1);
  const scope = await employeeScopeWhere(user);
  const canEdit = canWrite(user.roles, "recursos");
  const showStats = hasOrgWideOrTeamScope(user.roles);

  const where: Prisma.EmployeeWhereInput = {
    AND: [
      scope,
      params.departmentId ? { departmentId: params.departmentId } : {},
      params.status ? { status: params.status } : {},
      params.q
        ? {
            OR: [
              { firstName: { contains: params.q } },
              { lastName: { contains: params.q } },
              { email: { contains: params.q } },
              { jobTitle: { contains: params.q } },
            ],
          }
        : {},
    ],
  };

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [employees, filteredCount, departments, totalCount, activeCount, noAccessCount, newThisMonthCount] =
    await Promise.all([
      prisma.employee.findMany({
        where,
        include: {
          department: true,
          team: true,
          location: true,
          user: { select: { avatarKey: true, avatarImage: true } },
        },
        orderBy: [{ status: "asc" }, { lastName: "asc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.employee.count({ where }),
      prisma.department.findMany({ orderBy: { name: "asc" } }),
      showStats ? prisma.employee.count({ where: scope }) : Promise.resolve(0),
      showStats ? prisma.employee.count({ where: { AND: [scope, { status: "ACTIVE" }] } }) : Promise.resolve(0),
      showStats ? prisma.employee.count({ where: { AND: [scope, { userId: null }] } }) : Promise.resolve(0),
      showStats
        ? prisma.employee.count({ where: { AND: [scope, { hireDate: { gte: monthStart } }] } })
        : Promise.resolve(0),
    ]);
  const totalPages = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));

  return (
    <div>
      <PageHeader
        icon={Users}
        title="Colaboradores"
        description="Fichas, contratos e acessos de todos os colaboradores no seu âmbito."
        action={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <LinkButton href="/colaboradores/importar" variant="secondary">
                Importar Excel
              </LinkButton>
              <LinkButton href="/colaboradores/novo">
                + Novo colaborador
              </LinkButton>
            </div>
          ) : undefined
        }
      />

      {params.saved === "1" && (
        <SaveBanner status="success" message="Alteração guardada com sucesso." />
      )}

      {showStats && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total de colaboradores" value={totalCount} icon={Users} accent="violet" />
          <StatCard label="Ativos" value={activeCount} icon={UserCheck} accent="emerald" />
          <StatCard
            label="Sem conta de acesso"
            value={noAccessCount}
            icon={ShieldOff}
            accent="amber"
            hint="Ainda não convidados para a aplicação"
          />
          <StatCard label="Admitidos este mês" value={newThisMonthCount} icon={UserPlus} accent="sky" />
        </div>
      )}

      <Card>
      <form className="mb-6 flex flex-wrap items-center gap-2.5" method="get">
        <input
          type="text"
          name="q"
          defaultValue={params.q}
          placeholder="Nome, email, função..."
          className="w-64 rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
        />

        <div className="flex rounded-full border border-stone-200 p-0.5 dark:border-stone-700">
          {STATUS_OPTIONS.map((opt) => {
            const usp = new URLSearchParams();
            if (params.q) usp.set("q", params.q);
            if (params.departmentId) usp.set("departmentId", params.departmentId);
            if (opt.value) usp.set("status", opt.value);
            const active = (params.status ?? "") === opt.value;
            return (
              <Link
                key={opt.value}
                href={`/colaboradores?${usp.toString()}`}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  active
                    ? "bg-stone-800 text-white dark:bg-violet-600"
                    : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
                }`}
              >
                {opt.label}
              </Link>
            );
          })}
        </div>

        {params.departmentId && (
          <Link
            href={(() => {
              const usp = new URLSearchParams();
              if (params.q) usp.set("q", params.q);
              if (params.status) usp.set("status", params.status);
              return `/colaboradores?${usp.toString()}`;
            })()}
            className="flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300"
          >
            {departments.find((d) => d.id === params.departmentId)?.name ?? "Departamento"}
            <span aria-hidden>×</span>
          </Link>
        )}

        <DepartmentFilterSelect departments={departments} defaultValue={params.departmentId ?? ""} />
      </form>

      <EmployeesTable employees={employees} departments={departments} canEdit={canEdit} />

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-stone-500 dark:text-stone-400">
          <span>
            Página {page} de {totalPages} · {filteredCount} colaborador(es)
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`/colaboradores?${pageHref(params, page - 1)}`}
                className="rounded-md border border-stone-300 px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
              >
                Anterior
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`/colaboradores?${pageHref(params, page + 1)}`}
                className="rounded-md border border-stone-300 px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
              >
                Seguinte
              </Link>
            )}
          </div>
        </div>
      )}
      </Card>
    </div>
  );
}
