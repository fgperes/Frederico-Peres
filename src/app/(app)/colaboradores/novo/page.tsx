import { requireUser } from "@/lib/session";
import { canWrite, canManageEmployeeAccess } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, LinkButton } from "@/components/ui";
import { EmployeeForm } from "../employee-form";
import { createEmployee } from "../actions";
import { redirect } from "next/navigation";
import { UserPlus, Upload } from "lucide-react";

export default async function NovoColaboradorPage() {
  const user = await requireUser();
  if (!canWrite(user.roles, "recursos")) {
    redirect("/colaboradores");
  }

  const [departments, teams, locations, managers, jobTitleRows] = await Promise.all([
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.team.findMany({ orderBy: { name: "asc" } }),
    prisma.location.findMany({ orderBy: { name: "asc" } }),
    prisma.employee.findMany({ orderBy: { firstName: "asc" } }),
    prisma.employee.findMany({
      distinct: ["jobTitle"],
      select: { jobTitle: true },
      orderBy: { jobTitle: "asc" },
    }),
  ]);
  const jobTitles = jobTitleRows.map((r) => r.jobTitle);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        icon={UserPlus}
        title="Novo colaborador"
        description="Preencha a ficha por secções, ou importe vários de uma vez."
        action={
          <LinkButton href="/colaboradores" variant="secondary">
            Cancelar
          </LinkButton>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <EmployeeForm
            action={createEmployee}
            departments={departments}
            teams={teams}
            locations={locations}
            managers={managers}
            jobTitles={jobTitles}
            canCreateUser={canManageEmployeeAccess(user.roles)}
          />
        </Card>

        <Card>
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            <Upload size={16} className="text-stone-500 dark:text-stone-400" />
            Importar colaboradores
          </h2>
          <p className="mb-4 text-sm text-stone-500 dark:text-stone-400">
            Carregue um Excel com uma linha por colaborador, em vez de preencher a ficha um a um.
          </p>
          <LinkButton href="/colaboradores/importar" variant="secondary">
            Importar Excel
          </LinkButton>
        </Card>
      </div>
    </div>
  );
}
