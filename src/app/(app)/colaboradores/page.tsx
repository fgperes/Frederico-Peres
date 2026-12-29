import Link from "next/link";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { employeeScopeWhere, hasOrgWideOrTeamScope } from "@/lib/scope";
import { canWrite } from "@/lib/roles";
import { PageHeader, Card, StatCard, LinkButton } from "@/components/ui";
import { SaveBanner } from "@/components/save-banner";
import { EmployeesTable } from "./employees-table";
import type { Prisma } from "@prisma/client";
import { Users, UserCheck, UserPlus, ShieldOff } from "lucide-react";

const STATUS_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "ACTIVE", label: "Ativo" },
  { value: "INACTIVE", label: "Inativo" },
] as const;

export default async function ColaboradoresPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; departmentId?: string; status?: string; saved?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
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

  const [employees, departments, totalCount, activeCount, noAccessCount, newThisMonthCount] =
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
        take: 200,
      }),
      prisma.department.findMany({ orderBy: { name: "asc" } }),
      showStats ? prisma.employee.count({ where: scope }) : Promise.resolve(0),
      showStats ? prisma.employee.count({ where: { AND: [scope, { status: "ACTIVE" }] } }) : Promise.resolve(0),
      showStats ? prisma.employee.count({ where: { AND: [scope, { userId: null }] } }) : Promise.resolve(0),
      showStats
        ? prisma.employee.count({ where: { AND: [scope, { hireDate: { gte: monthStart } }] } })
        : Promise.resolve(0),
    ]);

  return (
    <div>
      <PageHeader
        icon={Users}
        title="Colaboradores"
        description="Ficha central de colaboradores e estrutura organizacional."
        action={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <LinkButton href="/colaboradores/importar" variant="secondary">
                Importar Excel
              </LinkButton>
              <LinkButton href="/colaboradores/novo">
                + Novo Colaborador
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

      <Card className="mb-6">
        <form className="flex flex-wrap items-end gap-3" method="get">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
              Pesquisar
            </label>
            <input
              type="text"
              name="q"
              defaultValue={params.q}
              placeholder="Nome, email, função..."
              className="w-56 rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
              Departamento
            </label>
            <select
              name="departmentId"
              defaultValue={params.departmentId ?? ""}
              className="rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
            >
              <option value="">Todos</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="rounded-md bg-stone-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-900 dark:bg-violet-600 dark:hover:bg-violet-700"
          >
            Filtrar
          </button>
        </form>

        <div className="mt-3 flex items-center gap-1.5">
          <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Estado</span>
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
        </div>
      </Card>

      <EmployeesTable employees={employees} departments={departments} canEdit={canEdit} />
    </div>
  );
}
