import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { accessFor, canWrite } from "@/lib/roles";
import { employeeScopeWhere } from "@/lib/scope";
import { PageHeader, Card, LinkButton, EmptyState } from "@/components/ui";
import Link from "next/link";
import { addDays } from "date-fns";
import { FileSignature } from "lucide-react";
import { getContractTypeLabels, getContractTypes } from "@/lib/contract-types";
import { ContractProfilesTable } from "./contract-profiles-table";
import { DownloadContractTemplateButton } from "./download-template-button";
import { getDocumentBranding } from "@/lib/document-branding";
import { AssignContractForm } from "./assign-contract-form";
import { ContractProfileForm } from "./contract-profile-form";
import { EmployeePicker } from "@/app/(app)/ferias/employee-picker";
import { redirect } from "next/navigation";

export default async function ContratosPage({
  searchParams,
}: {
  searchParams: Promise<{ horizon?: string; employeeId?: string }>;
}) {
  const user = await requireUser();
  const contratosAccess = accessFor(user.roles, "contratos");
  // Esta página lista todos os perfis de contrato da empresa — nunca para
  // quem só tem acesso "own" (vê o seu próprio contrato na ficha de
  // Colaboradores) nem para quem não tem acesso nenhum.
  if (contratosAccess !== "rw" && contratosAccess !== "ro") {
    redirect(user.employeeId ? `/colaboradores/${user.employeeId}/contratos` : "/dashboard");
  }
  const canEdit = canWrite(user.roles, "contratos");
  const scope = await employeeScopeWhere(user);
  const params = await searchParams;
  const horizonDays = Number(params.horizon ?? 30);

  const scopedEmployees = await prisma.employee.findMany({ where: scope });
  const employeeIds = scopedEmployees.map((e) => e.id);

  const selectedEmployeeId = canEdit ? (params.employeeId ?? "") : "";
  const [profiles, expiring, contractTypeLabels, contractTypes, branding, departments, teams, activeProfilesForAssign] =
    await Promise.all([
    prisma.contractProfile.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { assignments: { where: { status: "ACTIVE" } } } } },
    }),
    prisma.employeeContract.findMany({
      where: {
        employeeId: { in: employeeIds },
        status: "ACTIVE",
        endDate: { not: null, lte: addDays(new Date(), horizonDays) },
      },
      include: { employee: true, contractProfile: true },
      orderBy: { endDate: "asc" },
    }),
    getContractTypeLabels(),
    canEdit ? getContractTypes() : Promise.resolve([]),
    getDocumentBranding(),
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.team.findMany({ orderBy: { name: "asc" } }),
    canEdit
      ? prisma.contractProfile.findMany({ where: { active: true }, orderBy: { name: "asc" } })
      : Promise.resolve([]),
  ]);

  const selectedEmployee = selectedEmployeeId
    ? scopedEmployees.find((e) => e.id === selectedEmployeeId)
    : undefined;
  const selectedEmployeeActiveContract = selectedEmployee
    ? await prisma.employeeContract.findFirst({
        where: { employeeId: selectedEmployee.id, status: "ACTIVE" },
      })
    : null;

  const rows = profiles.map((p) => ({
    id: p.id,
    name: p.name,
    contractTypeLabel: contractTypeLabels[p.contractType] ?? p.contractType,
    weeklyHours: p.weeklyHours,
    weeklyRestDays: p.weeklyRestDays,
    worksWeekends: p.worksWeekends,
    worksHolidays: p.worksHolidays,
    active: p.active,
    employeeCount: p._count.assignments,
  }));

  return (
    <div>
      <PageHeader
        icon={FileSignature}
        title="Contratos de Trabalho"
        description="Perfis de contrato partilhados — condições fixas depois de criados; só o nome e o estado podem mudar."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DownloadContractTemplateButton companyName={branding.clientCompanyName} />
            {canEdit && <LinkButton href="/contratos/novo">+ Novo Contrato</LinkButton>}
          </div>
        }
      />

      {expiring.length > 0 && (
        <Card className="mb-6 border-amber-200 bg-amber-50 dark:border-amber-500/20 dark:bg-amber-500/10">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-amber-800">
              Contratos a expirar nos próximos {horizonDays} dias (CT-04/CT-06)
            </h2>
            <form method="get" className="flex items-center gap-2">
              <select name="horizon" defaultValue={horizonDays} className="rounded-md border border-amber-300 bg-white px-2 py-1 text-xs dark:border-amber-700 dark:bg-stone-800 dark:text-stone-100">
                {[15, 30, 60, 90].map((h) => (
                  <option key={h} value={h}>{h} dias</option>
                ))}
              </select>
              <button type="submit" className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700">
                Aplicar
              </button>
            </form>
          </div>
          <ul className="space-y-1 text-sm text-amber-900">
            {expiring.map((c) => (
              <li key={c.id}>
                <Link href={`/colaboradores/${c.employeeId}/contratos`} className="hover:underline">
                  {c.employee.firstName} {c.employee.lastName}
                </Link>{" "}
                —{" "}
                <Link href={`/contratos/${c.contractProfileId}`} className="hover:underline">
                  {contractTypeLabels[c.contractProfile.contractType] ?? c.contractProfile.contractType}
                </Link>{" "}
                — termina em {c.endDate?.toLocaleDateString("pt-PT")}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-0">
        {rows.length === 0 ? (
          <div className="p-6"><EmptyState message="Sem contratos registados." /></div>
        ) : (
          <ContractProfilesTable profiles={rows} />
        )}
      </Card>

      {canEdit && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">
              Novo perfil de contrato
            </h2>
            <ContractProfileForm contractTypes={contractTypes} />
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">
              Atribuir contrato a colaborador
            </h2>
            <EmployeePicker
              employees={scopedEmployees.map((e) => ({
                id: e.id,
                name: `${e.firstName} ${e.lastName}`,
                departmentId: e.departmentId,
                teamId: e.teamId,
              }))}
              departments={departments.map((d) => ({ id: d.id, name: d.name }))}
              teams={teams.map((t) => ({ id: t.id, name: t.name, departmentId: t.departmentId }))}
              selectedId={selectedEmployeeId}
              basePath="/contratos"
              label="Colaborador"
            />

            {selectedEmployee && (
              <div className="mt-4">
                {selectedEmployeeActiveContract && (
                  <p className="mb-3 text-xs text-stone-500 dark:text-stone-400">
                    Já tem um contrato ativo — atribuir um novo substitui-o. Para o rescindir sem substituir, use o
                    separador Contratos na{" "}
                    <Link href={`/colaboradores/${selectedEmployee.id}/contratos`} className="text-violet-700 hover:underline dark:text-violet-400">
                      ficha do colaborador
                    </Link>
                    .
                  </p>
                )}
                {activeProfilesForAssign.length === 0 ? (
                  <EmptyState message="Sem contratos ativos disponíveis. Crie um em Novo perfil de contrato." />
                ) : (
                  <AssignContractForm
                    employeeId={selectedEmployee.id}
                    profiles={activeProfilesForAssign.map((p) => ({
                      id: p.id,
                      name: p.name,
                      contractTypeLabel: contractTypeLabels[p.contractType] ?? p.contractType,
                      weeklyHours: p.weeklyHours,
                    }))}
                  />
                )}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
