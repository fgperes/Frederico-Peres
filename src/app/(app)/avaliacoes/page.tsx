import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { canWrite } from "@/lib/roles";
import { PageHeader, Card, EmptyState, LinkButton, Badge } from "@/components/ui";
import { DeleteTemplateButton } from "./delete-template-button";
import { TemplateForm } from "./template-form";
import { redirect, notFound } from "next/navigation";
import { ClipboardCheck, Plus } from "lucide-react";
import Link from "next/link";

export default async function AvaliacoesPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const user = await requireUser();
  if (!canWrite(user.roles, "avaliacoes")) redirect("/dashboard");
  const { edit: editId } = await searchParams;

  const templates = await prisma.evaluationTemplate.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: { select: { name: true } },
      _count: { select: { questions: true, evaluations: true } },
      assignments: {
        include: {
          team: { select: { name: true } },
          employee: { select: { firstName: true, lastName: true } },
        },
      },
      evaluations: { select: { scheduledDate: true, status: true } },
    },
  });

  const rows = templates.map((t) => {
    const teamNames = t.assignments.map((a) => a.team?.name).filter((v): v is string => !!v);
    const individualCount = t.assignments.filter((a) => a.employeeId).length;
    const assignedTo = [
      ...teamNames,
      ...(individualCount > 0 ? [`${individualCount} colaborador(es)`] : []),
    ];
    const nextDate = t.evaluations
      .map((e) => e.scheduledDate)
      .sort((a, b) => a.getTime() - b.getTime())[0];
    const completed = t.evaluations.filter((e) => e.status === "COMPLETED").length;
    return {
      id: t.id,
      name: t.name,
      createdByName: t.createdBy.name,
      questionCount: t._count.questions,
      assignedTo,
      nextDate,
      completed,
      total: t.evaluations.length,
      canDelete: t._count.evaluations === 0,
    };
  });

  let editTemplate = null;
  let teams: { id: string; name: string; departmentName: string }[] = [];
  let employees: { id: string; name: string }[] = [];
  if (editId) {
    const [template, teamsData, employeesData] = await Promise.all([
      prisma.evaluationTemplate.findUnique({
        where: { id: editId },
        include: {
          sections: { orderBy: { order: "asc" } },
          questions: { orderBy: { order: "asc" }, include: { options: { orderBy: { order: "asc" } } } },
          consequenceRules: true,
          assignments: true,
          evaluations: { select: { id: true }, take: 1 },
        },
      }),
      prisma.team.findMany({ orderBy: { name: "asc" }, include: { department: true } }),
      prisma.employee.findMany({
        where: { status: "ACTIVE" },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        select: { id: true, firstName: true, lastName: true },
      }),
    ]);
    if (!template) notFound();
    teams = teamsData.map((tm) => ({ id: tm.id, name: tm.name, departmentName: tm.department.name }));
    employees = employeesData.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }));

    const FALLBACK_SECTION_KEY = "__sem_seccao__";
    const hasOrphanQuestions = template.questions.some((q) => !q.sectionId);
    const sections = template.sections.map((s) => ({ key: s.id, title: s.title }));
    if (sections.length === 0 || hasOrphanQuestions) {
      sections.push({ key: FALLBACK_SECTION_KEY, title: sections.length > 0 ? "Sem secção" : "Secção 1" });
    }
    editTemplate = {
      id: template.id,
      name: template.name,
      hasSelfEvaluation: template.hasSelfEvaluation,
      sections,
      questions: template.questions.map((q) => ({
        key: q.id,
        sectionKey: q.sectionId ?? FALLBACK_SECTION_KEY,
        text: q.text,
        type: q.type as "SCALE" | "SINGLE_CHOICE" | "TEXT",
        maxScore: q.maxScore,
        scaleMin: q.scaleMin ?? 1,
        scaleMax: q.scaleMax ?? 5,
        options: q.options.map((o) => ({ key: o.id, label: o.label, points: o.points })),
      })),
      consequenceRules: template.consequenceRules.map((r) => ({
        key: r.id,
        minPercent: r.minPercent,
        consequence: r.consequence,
      })),
      teamIds: template.assignments.map((a) => a.teamId).filter((v): v is string => !!v),
      employeeIds: template.assignments.map((a) => a.employeeId).filter((v): v is string => !!v),
      isUsed: template.evaluations.length > 0,
    };
  }

  return (
    <div>
      <PageHeader
        icon={ClipboardCheck}
        title="Avaliações de Desempenho"
        description="Modelos de avaliação — perguntas pontuadas, consequências por resultado e a quem ficam atribuídos."
        action={
          <LinkButton href="/avaliacoes/novo">
            <Plus size={15} /> Novo modelo
          </LinkButton>
        }
      />

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={ClipboardCheck} message="Ainda não existem modelos de avaliação." />
        </Card>
      ) : (
        <Card className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50/60 text-xs uppercase tracking-wide text-stone-500 dark:border-stone-800 dark:text-stone-400">
                <tr>
                  <th className="px-4 py-3">Avaliação</th>
                  <th className="px-4 py-3">Perguntas</th>
                  <th className="px-4 py-3">Atribuição</th>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Progresso</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {rows.map((r) => (
                  <tr key={r.id} className={r.id === editId ? "bg-violet-50/60 dark:bg-violet-500/5" : ""}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-stone-900 dark:text-stone-100">{r.name}</p>
                      <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                        criado por {r.createdByName}
                      </p>
                    </td>
                    <td className="px-4 py-3">{r.questionCount}</td>
                    <td className="px-4 py-3">
                      {r.assignedTo.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {r.assignedTo.map((a, i) => (
                            <Badge key={i} color="blue">{a}</Badge>
                          ))}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">{r.nextDate ? r.nextDate.toLocaleDateString("pt-PT") : "—"}</td>
                    <td className="px-4 py-3">{r.total > 0 ? `${r.completed} / ${r.total}` : "—"}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link href={`/avaliacoes?edit=${r.id}`} className="text-violet-700 hover:underline dark:text-violet-400">
                        Editar
                      </Link>
                      {" · "}
                      <DeleteTemplateButton templateId={r.id} canDelete={r.canDelete} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editTemplate && (
        <Card className="mt-6">
          <h2 className="mb-4 text-sm font-semibold text-stone-900 dark:text-stone-100">
            Editar: {editTemplate.name}
          </h2>
          <TemplateForm teams={teams} employees={employees} initial={editTemplate} />
        </Card>
      )}
    </div>
  );
}
