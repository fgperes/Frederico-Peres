import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { canWrite, canRead } from "@/lib/roles";
import { employeeScopeWhere } from "@/lib/scope";
import { PageHeader, Card, Badge, Button, LinkButton } from "@/components/ui";
import { AvatarImage } from "@/lib/avatars";
import { ColaboradorTabs } from "./tabs";
import { FichaBody } from "./ficha-body";
import { updateEmployee, setEmployeeStatus } from "../actions";
import { notFound } from "next/navigation";
import { User, Banknote } from "lucide-react";

export default async function ColaboradorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const scope = await employeeScopeWhere(user);

  const employee = await prisma.employee.findFirst({
    where: { AND: [{ id }, scope] },
    include: {
      history: { orderBy: { createdAt: "desc" }, take: 10 },
      user: { select: { avatarKey: true, avatarImage: true } },
    },
  });

  if (!employee) notFound();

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

  const canEdit = canWrite(user.roles, "recursos");
  const boundUpdate = updateEmployee.bind(null, employee.id);
  const toggleStatus = setEmployeeStatus.bind(
    null,
    employee.id,
    employee.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
  );

  return (
    <div>
      <PageHeader
        icon={User}
        avatar={
          <AvatarImage
            avatarKey={employee.user?.avatarKey}
            avatarImage={employee.user?.avatarImage}
            name={`${employee.firstName} ${employee.lastName}`}
            size={40}
          />
        }
        title={`${employee.firstName} ${employee.lastName}`}
        description={
          employee.employeeNumber
            ? `${employee.jobTitle} · Nº ${employee.employeeNumber}`
            : employee.jobTitle
        }
        action={
          <div className="flex flex-wrap items-center gap-3">
            <Badge color={employee.status === "ACTIVE" ? "green" : "slate"}>
              {employee.status === "ACTIVE" ? "Ativo" : "Inativo"}
            </Badge>
            {canRead(user.roles, "payroll") && (
              <LinkButton href={`/payroll/${employee.id}`} variant="secondary">
                <Banknote size={14} /> Payroll
              </LinkButton>
            )}
            {canEdit && (
              <form action={toggleStatus}>
                <Button variant="secondary" type="submit">
                  {employee.status === "ACTIVE" ? "Desativar" : "Reativar"}
                </Button>
              </form>
            )}
          </div>
        }
      />

      <ColaboradorTabs employeeId={employee.id} />

      <FichaBody
        employee={employee}
        canEdit={canEdit}
        departments={departments}
        teams={teams}
        locations={locations}
        managers={managers}
        jobTitles={jobTitles}
        action={boundUpdate}
      />

      {employee.history.length > 0 && (
        <Card className="mt-6">
          <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">
            Histórico de Alterações
          </h2>
          <ul className="space-y-2 text-sm">
            {employee.history.map((h) => (
              <li key={h.id} className="text-stone-600 dark:text-stone-400">
                <span className="font-medium">{h.field}</span>:{" "}
                {h.oldValue ?? "—"} → {h.newValue ?? "—"}{" "}
                <span className="text-xs text-stone-500 dark:text-stone-500">
                  ({h.changedBy}, {h.createdAt.toLocaleDateString("pt-PT")})
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
