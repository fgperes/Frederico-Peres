import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { accessFor, canWrite } from "@/lib/roles";
import { redirect } from "next/navigation";
import { PageHeader, LinkButton, StatCard } from "@/components/ui";
import { GraduationCap, Clock, Users, AlertTriangle, CalendarClock } from "lucide-react";
import { FormacaoTabs } from "../tabs";
import { FormacoesPanel } from "./formacoes-panel";

export default async function FormacoesPage() {
  const user = await requireUser();
  const access = accessFor(user.roles, "formacao");
  if (access === "own") redirect("/formacao");
  if (access !== "rw" && access !== "ro") redirect("/dashboard");
  const canEdit = canWrite(user.roles, "formacao");

  const [trainings, modalities, entities, employees] = await Promise.all([
    prisma.training.findMany({
      include: {
        modality: { select: { code: true, description: true } },
        entity: { select: { name: true } },
        sessions: { orderBy: { date: "asc" } },
        enrollments: { include: { employee: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.trainingModality.findMany({ orderBy: { code: "asc" } }),
    prisma.trainingEntity.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.employee.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, firstName: true, lastName: true },
      orderBy: { firstName: "asc" },
    }),
  ]);

  const yearStart = new Date(new Date().getFullYear(), 0, 1);
  const yearEnd = new Date(new Date().getFullYear() + 1, 0, 1);
  const now = new Date();

  const hoursByEmployeeThisYear = new Map<string, number>();
  let totalHoursThisYear = 0;
  let scheduledActions = 0;
  for (const t of trainings) {
    const sessionsThisYear = t.sessions.filter((s) => s.date >= yearStart && s.date < yearEnd);
    const hoursThisYear = sessionsThisYear.reduce((sum, s) => sum + s.hours, 0);
    totalHoursThisYear += hoursThisYear;
    if (t.sessions.some((s) => s.date >= now)) scheduledActions++;
    for (const enrollment of t.enrollments) {
      hoursByEmployeeThisYear.set(
        enrollment.employeeId,
        (hoursByEmployeeThisYear.get(enrollment.employeeId) ?? 0) + hoursThisYear
      );
    }
  }
  const belowLegalMinimum = employees.filter((e) => (hoursByEmployeeThisYear.get(e.id) ?? 0) < 40).length;
  const avgHoursPerEmployee = employees.length > 0 ? totalHoursThisYear / employees.length : 0;

  return (
    <div>
      <PageHeader
        icon={GraduationCap}
        title="Formação"
        description="Registo de formações, cronograma e colaboradores inscritos."
        action={
          canEdit ? (
            <LinkButton href="/formacao/formacoes/modalidades" variant="secondary">
              Modalidades
            </LinkButton>
          ) : undefined
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Horas de formação (ano)" value={`${totalHoursThisYear}h`} icon={Clock} accent="violet" />
        <StatCard
          label="Média por colaborador"
          value={`${avgHoursPerEmployee.toFixed(1)}h`}
          icon={Users}
          accent="sky"
        />
        <StatCard label="Abaixo das 40h legais" value={belowLegalMinimum} icon={AlertTriangle} accent="amber" />
        <StatCard label="Ações agendadas" value={scheduledActions} icon={CalendarClock} accent="emerald" />
      </div>

      <FormacaoTabs />
      <FormacoesPanel
        canEdit={canEdit}
        modalities={modalities.map((m) => ({ id: m.id, code: m.code, description: m.description, active: m.active }))}
        entities={entities.map((e) => ({ id: e.id, name: e.name }))}
        employees={employees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }))}
        initialTrainings={trainings.map((t) => ({
          id: t.id,
          name: t.name,
          modalityLabel: `${t.modality.code} — ${t.modality.description}`,
          entityName: t.entity?.name ?? null,
          description: t.description,
          totalHours: t.sessions.reduce((sum, s) => sum + s.hours, 0),
          firstDate: t.sessions[0]?.date.toISOString() ?? null,
          lastDate: t.sessions[t.sessions.length - 1]?.date.toISOString() ?? null,
          sessionCount: t.sessions.length,
          enrolledEmployeeIds: t.enrollments.map((e) => e.employeeId),
          enrolledNames: t.enrollments.map((e) => `${e.employee.firstName} ${e.employee.lastName}`),
        }))}
      />
    </div>
  );
}
