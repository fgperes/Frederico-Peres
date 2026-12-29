import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { PageHeader, Card, StatCard, Badge, LinkButton, EmptyState } from "@/components/ui";
import { ROLE_LABELS, MODULES, accessFor, canRead, canWrite, isSystemAdmin } from "@/lib/roles";
import { employeeScopeWhere } from "@/lib/scope";
import { describeAuditLog } from "@/lib/audit-labels";
import { AvatarImage } from "@/lib/avatars";
import { formatDateTime } from "@/lib/format";
import { getVisibleNews } from "@/lib/news";
import { getTodaysAnniversaries, getMyAlreadyCommentedKeys, getUpcomingAbsences } from "@/lib/anniversaries";
import { getModuleSubscription } from "@/lib/subscriptions";
import { loadColaboradorDashboardData } from "./colaborador-data";
import { ClockWidget } from "@/components/clock-widget";
import { ApproveAllButton } from "./approve-all-button";
import { approveAllVacationPeriods } from "../ferias/actions";
import { approveAllPendingAbsences } from "../ausencias/actions";
import { AnniversaryWidget } from "./anniversary-widget";
import { MonthlyAnniversariesList, type MonthlyAnniversaryEntry } from "./monthly-anniversaries";
import { NewsComposer } from "@/components/topbar/news-composer";
import { ROLES } from "@/lib/roles";
import Link from "next/link";
import { addDays } from "date-fns";
import {
  Users,
  PalmtreeIcon,
  FileSignature,
  Activity,
  CalendarClock,
  AlertTriangle,
  Megaphone,
  Building2,
  Cake,
  ClipboardCheck,
  CalendarDays,
} from "lucide-react";

export default async function DashboardPage() {
  const user = await requireUser();
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { name: true, avatarKey: true, avatarImage: true },
  });

  // A hierarquia de perfis decide qual painel ver: quem só tem o perfil
  // Colaborador (âmbito "own" em recursos) vê o seu painel pessoal; todos
  // os restantes perfis (com âmbito "ro"/"rw" — Gestor, RH, Auditor, etc.)
  // veem o painel de gestão, sempre restrito ao seu âmbito de dados.
  const isManagement = accessFor(user.roles, "recursos") !== "own";
  const userIsSystemAdmin = isSystemAdmin(user.roles);
  // Perfil Auditor / Só-Leitura (ou qualquer combinação de perfis sem
  // escrita em nenhum módulo): mesma vista de consulta do painel de
  // gestão, mas sem o painel de "Ações pendentes" com botões de aprovação.
  const isAuditorOnly = isManagement && MODULES.every((m) => !canWrite(user.roles, m));

  const [todaysAnniversaries, subscription, managementData, colaboradorData] = await Promise.all([
    getTodaysAnniversaries(),
    getModuleSubscription(),
    isManagement ? loadManagementDashboardData(user) : Promise.resolve(null),
    // "O meu dia" aparece no design mesmo nos painéis de gestão (quem gere
    // também é colaborador) — por isso carrega-se sempre que há ficha.
    loadColaboradorDashboardData(user),
  ]);
  const alreadyCommentedKeys = await getMyAlreadyCommentedKeys(user.id, todaysAnniversaries);

  const now = new Date();
  const greeting = now.getHours() < 12 ? "Bom dia" : now.getHours() < 20 ? "Boa tarde" : "Boa noite";
  const dateLabel = now.toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div>
      <PageHeader
        avatar={
          <AvatarImage
            avatarKey={dbUser?.avatarKey}
            avatarImage={dbUser?.avatarImage}
            name={user.name ?? ""}
            size={40}
          />
        }
        title={`${greeting}, ${user.name?.split(" ")[0]}`}
        description={`${dateLabel.charAt(0).toUpperCase()}${dateLabel.slice(1)}`}
        action={
          <span className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300">
            Vista de {user.roles.map((r) => ROLE_LABELS[r]).join(", ")}
          </span>
        }
      />

      {isAuditorOnly && <AuditorBanner />}
      {managementData && <PendingActionsPanel data={managementData} readOnly={isAuditorOnly} />}

      {managementData ? (
        <ManagementStatCards data={managementData} />
      ) : colaboradorData ? (
        <ColaboradorStatCards data={colaboradorData} />
      ) : null}

      {managementData ? (
        <div className="mb-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          {colaboradorData && <MyDayCard data={colaboradorData} />}
          <AusentesHojeCard today={managementData.absentToday} />
          <Card>
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
              <Cake size={16} className="text-stone-500 dark:text-stone-400" />
              Aniversários
            </h2>
            {todaysAnniversaries.length === 0 ? (
              <p className="text-sm text-stone-500 dark:text-stone-400">Sem aniversários hoje.</p>
            ) : (
              <AnniversaryWidget
                entries={todaysAnniversaries}
                alreadyCommentedKeys={alreadyCommentedKeys}
                currentEmployeeId={user.employeeId}
                isSystemAdmin={userIsSystemAdmin}
                workAnniversaryEnabled={subscription.workAnniversaryEnabled}
              />
            )}
          </Card>
        </div>
      ) : (
        (todaysAnniversaries.length > 0 || userIsSystemAdmin) && (
          <Card className="mb-8">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
              <Cake size={16} className="text-stone-500 dark:text-stone-400" />
              Aniversários de hoje
            </h2>
            <AnniversaryWidget
              entries={todaysAnniversaries}
              alreadyCommentedKeys={alreadyCommentedKeys}
              currentEmployeeId={user.employeeId}
              isSystemAdmin={userIsSystemAdmin}
              workAnniversaryEnabled={subscription.workAnniversaryEnabled}
            />
          </Card>
        )
      )}

      <NewsSection roles={user.roles} canPublishNews={user.canPublishNews} />

      {managementData ? (
        <ManagementDashboardBody data={managementData} currentEmployeeId={user.employeeId} />
      ) : colaboradorData ? (
        <ColaboradorDashboardBody data={colaboradorData} />
      ) : (
        <EmptyState message="Não existe uma ficha de colaborador associada à sua conta." />
      )}
    </div>
  );
}

// "O meu dia" tal como no design: 4 mini-estatísticas num grid 2x2 + atalhos
// de acesso rápido, num único cartão compacto (substitui os StatCards a toda
// a largura usados antes para a mesma informação).
function MyDayCard({ data }: { data: NonNullable<Awaited<ReturnType<typeof loadColaboradorDashboardData>>> }) {
  return (
    <Card>
      <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">O meu dia</h2>
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        <div className="rounded-lg border border-stone-200 p-2.5 dark:border-stone-800">
          <p className="text-xs text-stone-500 dark:text-stone-400">Próximo turno</p>
          <p className="mt-0.5 text-sm font-semibold text-stone-900 dark:text-stone-100">
            {data.nextShift
              ? `${data.nextShift.date.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit" })} ${data.nextShift.startTime}–${data.nextShift.endTime}`
              : "—"}
          </p>
        </div>
        <div className="rounded-lg border border-stone-200 p-2.5 dark:border-stone-800">
          <p className="text-xs text-stone-500 dark:text-stone-400">Dias de férias disponíveis</p>
          <p className="mt-0.5 text-sm font-semibold text-stone-900 dark:text-stone-100">
            {data.feriasDisponiveis !== null ? data.feriasDisponiveis.toFixed(1) : "—"}
          </p>
        </div>
        <div className="rounded-lg border border-stone-200 p-2.5 dark:border-stone-800">
          <p className="text-xs text-stone-500 dark:text-stone-400">Os meus pedidos pendentes</p>
          <p className="mt-0.5 text-sm font-semibold text-stone-900 dark:text-stone-100">{data.pendingAbsences}</p>
        </div>
        <div className="rounded-lg border border-stone-200 p-2.5 dark:border-stone-800">
          <p className="text-xs text-stone-500 dark:text-stone-400">Picagens por justificar</p>
          <p className="mt-0.5 text-sm font-semibold text-stone-900 dark:text-stone-100">{data.unjustifiedDeviations}</p>
        </div>
      </div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
        Acesso rápido
      </h3>
      <div className="flex flex-wrap gap-2">
        <LinkButton href="/picagens" variant="secondary">Registar picagem</LinkButton>
        <LinkButton href="/ausencias" variant="secondary">Pedir ausência</LinkButton>
        <LinkButton href="/horarios" variant="secondary">Ver horário</LinkButton>
        <LinkButton href="/contratos" variant="secondary">O meu contrato</LinkButton>
      </div>
    </Card>
  );
}

function AusentesHojeCard({
  today,
}: {
  today: {
    id: string;
    employee: { id: string; firstName: string; lastName: string };
    absenceType: { name: string; isVacation: boolean };
  }[];
}) {
  return (
    <Card>
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
        <CalendarDays size={16} className="text-stone-500 dark:text-stone-400" />
        Ausentes hoje
      </h2>
      {today.length === 0 ? (
        <p className="text-sm text-stone-500 dark:text-stone-400">Ninguém ausente hoje.</p>
      ) : (
        <ul className="divide-y divide-stone-100 dark:divide-stone-800">
          {today.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <Link
                href={`/colaboradores/${a.employee.id}`}
                className="font-medium text-violet-700 hover:underline dark:text-violet-400"
              >
                {a.employee.firstName} {a.employee.lastName}
              </Link>
              <Badge color={a.absenceType.isVacation ? "blue" : "slate"}>{a.absenceType.name}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AbsencesCard({
  today,
  upcoming,
}: {
  today?: {
    id: string;
    employee: { id: string; firstName: string; lastName: string };
    absenceType: { name: string; isVacation: boolean };
  }[];
  upcoming: Awaited<ReturnType<typeof getUpcomingAbsences>>;
}) {
  const hasToday = !!today && today.length > 0;
  const hasUpcoming = upcoming.length > 0;

  return (
    <Card>
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
        <CalendarDays size={16} className="text-stone-500 dark:text-stone-400" />
        Ausências e Férias
      </h2>
      {!hasToday && !hasUpcoming ? (
        <p className="text-sm text-stone-500 dark:text-stone-400">Sem ausências a registar.</p>
      ) : (
        <div className="space-y-5">
          {today !== undefined && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
                Hoje
              </h3>
              {hasToday ? (
                <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                  {today.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <Link
                        href={`/colaboradores/${a.employee.id}`}
                        className="font-medium text-violet-700 hover:underline dark:text-violet-400"
                      >
                        {a.employee.firstName} {a.employee.lastName}
                      </Link>
                      <Badge color={a.absenceType.isVacation ? "blue" : "slate"}>{a.absenceType.name}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-stone-500 dark:text-stone-400">Ninguém ausente hoje.</p>
              )}
            </div>
          )}
          <div>
            {today !== undefined && (
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
                Próximas
              </h3>
            )}
            {hasUpcoming ? (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                {upcoming.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div>
                      <Link
                        href={`/colaboradores/${a.employeeId}`}
                        className="font-medium text-violet-700 hover:underline dark:text-violet-400"
                      >
                        {a.employeeName}
                      </Link>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {a.startDate.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit" })}
                        {a.startDate.getTime() !== a.endDate.getTime()
                          ? ` a ${a.endDate.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit" })}`
                          : ""}
                      </p>
                    </div>
                    <Badge color={a.isVacation ? "blue" : "slate"}>{a.typeName}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone-500 dark:text-stone-400">Sem ausências agendadas.</p>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

async function NewsSection({ roles, canPublishNews }: { roles: string[]; canPublishNews: boolean }) {
  const news = await getVisibleNews(roles);
  if (news.length === 0 && !canPublishNews) return null;

  return (
    <Card className="mb-8">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
          <Megaphone size={16} className="text-stone-500 dark:text-stone-400" />
          Notícias e atividade
        </h2>
        {canPublishNews && (
          <NewsComposer roles={ROLES.map((key) => ({ key, label: ROLE_LABELS[key] }))} labeled />
        )}
      </div>
      {news.length === 0 ? (
        <p className="text-sm text-stone-500 dark:text-stone-400">Sem notícias publicadas.</p>
      ) : (
      <ul className="divide-y divide-stone-100 dark:divide-stone-800">
        {news.map((n) => (
          <li key={n.id} className="py-3 first:pt-0 last:pb-0">
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">{n.subject}</p>
              <span className="shrink-0 text-[11px] text-stone-400 dark:text-stone-500">{formatDateTime(n.createdAt)}</span>
            </div>
            <div
              className="prose prose-sm max-w-none text-sm text-stone-700 dark:text-stone-300"
              dangerouslySetInnerHTML={{ __html: n.bodyHtml }}
            />
            <p className="mt-1 text-[11px] text-stone-400 dark:text-stone-500">por {n.author.name}</p>
          </li>
        ))}
      </ul>
      )}
    </Card>
  );
}

const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

async function loadManagementDashboardData(user: Awaited<ReturnType<typeof requireUser>>) {
  const scope = await employeeScopeWhere(user);
  const canAusencias = canRead(user.roles, "ausencias");
  const canFerias = canRead(user.roles, "ferias");
  const canContratos = canRead(user.roles, "contratos");
  const canPicagens = canRead(user.roles, "picagens");
  const canAvaliacoes = canRead(user.roles, "avaliacoes");
  const canAcessos = canRead(user.roles, "acessos");

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Datas de nascimento/admissão são guardadas à meia-noite UTC — usar o
  // mês UTC evita desalinhar um dia consoante o fuso horário do servidor.
  const currentMonth = today.getUTCMonth();

  const [
    teamEmployees,
    pendingAusencias,
    pendingFerias,
    expiringContracts,
    openDeviations,
    overdueEvaluations,
    absentToday,
    recentAudit,
    departments,
    upcomingAbsences,
  ] = await Promise.all([
    // Lista leve do âmbito do utilizador — alimenta o total, o gráfico por
    // departamento e os aniversários, sem repetir a mesma consulta 3 vezes.
    prisma.employee.findMany({
      where: { ...scope, status: "ACTIVE" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        departmentId: true,
        birthDate: true,
        hireDate: true,
        user: { select: { avatarKey: true, avatarImage: true } },
      },
    }),
    canAusencias
      ? prisma.absence.count({ where: { employee: scope, status: "PENDING", absenceType: { isVacation: false } } })
      : 0,
    canFerias
      ? prisma.absence.count({ where: { employee: scope, status: "PENDING", absenceType: { isVacation: true } } })
      : 0,
    canContratos
      ? prisma.employeeContract.count({
          where: {
            employee: scope,
            status: "ACTIVE",
            endDate: { not: null, lte: addDays(new Date(), 30) },
          },
        })
      : 0,
    canPicagens
      ? prisma.timeClockEntry.count({
          where: {
            employee: scope,
            hasDeviation: true,
            justificationStatus: "PENDING",
          },
        })
      : 0,
    canAvaliacoes
      ? prisma.evaluation.count({
          where: { employee: scope, status: "SCHEDULED", scheduledDate: { lte: new Date() } },
        })
      : 0,
    canAusencias || canFerias
      ? prisma.absence.findMany({
          where: { employee: scope, status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } },
          include: { employee: { select: { id: true, firstName: true, lastName: true } }, absenceType: { select: { name: true, isVacation: true } } },
          take: 8,
        })
      : [],
    canAcessos
      ? prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { user: true } })
      : [],
    prisma.department.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    canAusencias || canFerias ? getUpcomingAbsences(scope) : Promise.resolve([]),
  ]);

  const employeeCount = teamEmployees.length;

  // Duas métricas não-redundantes para as cartões abaixo do painel de Ações
  // pendentes (que já mostra férias/ausências/contratos a expirar/desvios/
  // avaliações atrasadas com botão de ação) — tal como no design, que não
  // repete os mesmos números em cartões passivos.
  const hiresThisMonth = teamEmployees.filter(
    (e) => e.hireDate && e.hireDate.getUTCMonth() === currentMonth && e.hireDate.getUTCFullYear() === today.getUTCFullYear()
  ).length;

  const avgEvaluationSatisfaction = canAvaliacoes
    ? await (async () => {
        const ninetyDaysAgo = addDays(new Date(), -90);
        const completed = await prisma.evaluation.findMany({
          where: { employee: scope, status: "COMPLETED", managerCompletedAt: { gte: ninetyDaysAgo }, managerPercent: { not: null } },
          select: { managerPercent: true },
        });
        if (completed.length === 0) return null;
        const avgPercent = completed.reduce((sum, e) => sum + (e.managerPercent ?? 0), 0) / completed.length;
        return Math.round((avgPercent / 100) * 5 * 10) / 10; // escala de 0 a 5, 1 casa decimal
      })()
    : null;

  const deptNameById = new Map(departments.map((d) => [d.id, d.name]));
  const countByDept = new Map<string, number>();
  for (const e of teamEmployees) {
    const key = e.departmentId ?? "__none__";
    countByDept.set(key, (countByDept.get(key) ?? 0) + 1);
  }
  const deptBars = [...countByDept.entries()]
    .map(([deptId, count]) => ({
      id: deptId === "__none__" ? null : deptId,
      name: deptId === "__none__" ? "Sem departamento" : (deptNameById.get(deptId) ?? "—"),
      count,
    }))
    .sort((a, b) => b.count - a.count);
  const maxDeptCount = Math.max(1, ...deptBars.map((d) => d.count));

  // Exclui o próprio dia de hoje: já aparece no cartão "Aniversários" acima —
  // esta lista mensal é só o complemento (antes e depois de hoje), sem repetir.
  const monthlyEntries: MonthlyAnniversaryEntry[] = [
    ...teamEmployees
      .filter((e) => e.birthDate && e.birthDate.getUTCMonth() === currentMonth && e.birthDate.getUTCDate() !== today.getUTCDate())
      .map((e) => ({
        employeeId: e.id,
        firstName: e.firstName,
        lastName: e.lastName,
        avatarKey: e.user?.avatarKey ?? null,
        avatarImage: e.user?.avatarImage ?? null,
        kind: "BIRTHDAY" as const,
        day: e.birthDate!.getUTCDate(),
      })),
    ...teamEmployees
      .filter(
        (e) =>
          e.hireDate &&
          e.hireDate.getUTCMonth() === currentMonth &&
          e.hireDate.getUTCFullYear() < today.getUTCFullYear() &&
          e.hireDate.getUTCDate() !== today.getUTCDate()
      )
      .map((e) => ({
        employeeId: e.id,
        firstName: e.firstName,
        lastName: e.lastName,
        avatarKey: e.user?.avatarKey ?? null,
        avatarImage: e.user?.avatarImage ?? null,
        kind: "WORK_ANNIVERSARY" as const,
        day: e.hireDate!.getUTCDate(),
        years: today.getUTCFullYear() - e.hireDate!.getUTCFullYear(),
      })),
  ].sort((a, b) => a.day - b.day);

  const alreadyCommentedMonthlyKeys = await getMyAlreadyCommentedKeys(
    user.id,
    monthlyEntries.map((e) => ({ employeeId: e.employeeId, kind: e.kind }))
  );

  // Estado de hoje por colaborador do âmbito — reutiliza absentToday (já
  // limitado ao âmbito do utilizador) para marcar quem está ausente e com
  // quê, sem repetir a consulta.
  const absenceByEmployeeId = new Map(absentToday.map((a) => [a.employeeId, a.absenceType]));
  const teamRoster = teamEmployees
    .map((e) => {
      const absenceType = absenceByEmployeeId.get(e.id);
      return {
        id: e.id,
        name: `${e.firstName} ${e.lastName}`,
        statusLabel: absenceType?.name ?? "Ativo",
        isAbsent: !!absenceType,
        isVacation: absenceType?.isVacation ?? false,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    employeeCount,
    hiresThisMonth,
    avgEvaluationSatisfaction,
    canAusencias,
    canFerias,
    canContratos,
    canPicagens,
    canAvaliacoes,
    canAcessos,
    pendingAusencias,
    pendingFerias,
    expiringContracts,
    openDeviations,
    overdueEvaluations,
    deptBars,
    maxDeptCount,
    absentToday,
    recentAudit,
    upcomingAbsences,
    monthlyEntries,
    alreadyCommentedMonthlyKeys,
    monthName: MONTH_NAMES[currentMonth],
    todayDay: today.getUTCDate(),
    teamRoster,
  };
}

// Promove férias/ausências/desvios/avaliações por aprovar ao topo do
// dashboard, com um botão "Rever" por item — em vez de só números passivos
// nos StatCards abaixo, que obrigavam a adivinhar onde agir.
const PENDING_BADGE_COLORS = {
  blue: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  rose: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
} as const;

function PendingActionsPanel({
  data,
  readOnly,
}: {
  data: Awaited<ReturnType<typeof loadManagementDashboardData>>;
  readOnly: boolean;
}) {
  const items: {
    key: string;
    label: string;
    hint: string;
    count: number;
    href: string;
    color: keyof typeof PENDING_BADGE_COLORS;
    bulkAction?: () => ReturnType<typeof approveAllVacationPeriods>;
  }[] = [];
  if (data.canFerias && data.pendingFerias > 0) {
    items.push({
      key: "ferias",
      label: "Férias pendentes",
      hint: "aguardam aprovação",
      count: data.pendingFerias,
      href: "/ferias/aprovacoes",
      color: "blue",
      bulkAction: approveAllVacationPeriods,
    });
  }
  if (data.canAusencias && data.pendingAusencias > 0) {
    items.push({
      key: "ausencias",
      label: "Ausências pendentes",
      hint: "aguardam aprovação",
      count: data.pendingAusencias,
      href: "/ausencias",
      color: "amber",
      bulkAction: approveAllPendingAbsences,
    });
  }
  if (data.canPicagens && data.openDeviations > 0) {
    items.push({ key: "picagens", label: "Desvios de picagem por rever", hint: "últimos 7 dias", count: data.openDeviations, href: "/picagens/execucao", color: "rose" });
  }
  if (data.canAvaliacoes && data.overdueEvaluations > 0) {
    items.push({ key: "avaliacoes", label: "Avaliações atrasadas", hint: "prazo ultrapassado", count: data.overdueEvaluations, href: "/avaliacoes", color: "rose" });
  }
  if (data.canContratos && data.expiringContracts > 0) {
    items.push({ key: "contratos", label: "Contratos a expirar", hint: "nos próximos 30 dias", count: data.expiringContracts, href: "/contratos?horizon=30", color: "amber" });
  }

  if (items.length === 0) return null;

  const total = items.reduce((sum, item) => sum + item.count, 0);

  return (
    <Card className="mb-8 border-violet-200 bg-violet-50/40 dark:border-violet-500/20 dark:bg-violet-500/5">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
        <AlertTriangle size={16} className="text-violet-600 dark:text-violet-400" />
        {readOnly ? "Itens pendentes (consulta)" : "Ações pendentes"}{" "}
        <span className="font-medium text-stone-500 dark:text-stone-400">· {total} no total</span>
      </h2>
      <ul className="divide-y divide-stone-100 dark:divide-stone-800">
        {items.map((item) => (
          <li key={item.key} className="flex items-center gap-3.5 py-3">
            <span
              className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] text-[13px] font-bold ${PENDING_BADGE_COLORS[item.color]}`}
            >
              {item.count}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-stone-900 dark:text-stone-100">{item.label}</div>
              <div className="text-xs text-stone-500 dark:text-stone-400">{item.hint}</div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {readOnly ? (
                <span className="text-xs italic text-stone-400 dark:text-stone-500">
                  sem ações disponíveis
                </span>
              ) : (
                <>
                  {item.bulkAction && <ApproveAllButton action={item.bulkAction} itemLabel={item.label.toLowerCase()} />}
                  <LinkButton href={item.href} variant="secondary">
                    Rever
                  </LinkButton>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function AuditorBanner() {
  return (
    <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      Acesso só de leitura — pode consultar todos os módulos, mas não pode editar, aprovar,
      publicar nem eliminar.
    </div>
  );
}

// Só 3 métricas, nenhuma repetida do painel de Ações pendentes acima (que já
// mostra férias/ausências/contratos/desvios/avaliações com botão de ação) —
// tal como no design, que também não duplica números.
function ManagementStatCards({ data }: { data: Awaited<ReturnType<typeof loadManagementDashboardData>> }) {
  return (
    <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
      <StatCard
        label="Colaboradores ativos"
        value={data.employeeCount}
        icon={Users}
        accent="violet"
        href="/colaboradores?status=ACTIVE"
      />
      <StatCard
        label="Admitidos este mês"
        value={data.hiresThisMonth}
        icon={Building2}
        accent="sky"
        href="/colaboradores"
      />
      {data.canAvaliacoes && (
        <StatCard
          label="Satisfação nas avaliações"
          value={data.avgEvaluationSatisfaction != null ? `${data.avgEvaluationSatisfaction.toFixed(1)}/5` : "—"}
          hint="últimos 90 dias"
          icon={ClipboardCheck}
          accent="amber"
          href="/avaliacoes"
        />
      )}
    </div>
  );
}

function ManagementDashboardBody({
  data,
  currentEmployeeId,
}: {
  data: Awaited<ReturnType<typeof loadManagementDashboardData>>;
  currentEmployeeId: string | null;
}) {
  return (
    <>
      {data.teamRoster.length > 0 && (
        <Card className="mb-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
              <Users size={16} className="text-stone-500 dark:text-stone-400" />
              A minha equipa <span className="font-normal text-stone-400 dark:text-stone-500">· {data.teamRoster.length}</span>
            </h2>
            <Link href="/colaboradores" className="text-xs font-medium text-violet-700 hover:underline dark:text-violet-400">
              Ver todos
            </Link>
          </div>
          <ul className="divide-y divide-stone-100 dark:divide-stone-800">
            {data.teamRoster.slice(0, 10).map((member) => (
              <li key={member.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <Link
                  href={`/colaboradores/${member.id}`}
                  className="font-medium text-violet-700 hover:underline dark:text-violet-400"
                >
                  {member.name}
                  {member.id === currentEmployeeId ? " (eu)" : ""}
                </Link>
                <Badge color={!member.isAbsent ? "green" : member.isVacation ? "blue" : "slate"}>
                  {member.statusLabel}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            <Building2 size={16} className="text-stone-500 dark:text-stone-400" />
            Colaboradores por departamento
          </h2>
          {data.deptBars.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400">Sem colaboradores no seu âmbito.</p>
          ) : (
            <ul className="space-y-2.5">
              {data.deptBars.map((d) => (
                <li key={d.id ?? "none"}>
                  <Link
                    href={d.id ? `/colaboradores?departmentId=${d.id}` : "/colaboradores"}
                    title={`${d.count} colaborador(es) em ${d.name}`}
                    className="group block"
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700 group-hover:text-violet-700 dark:text-stone-300 dark:group-hover:text-violet-400">
                        {d.name}
                      </span>
                      <span className="text-stone-500 dark:text-stone-400">{d.count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
                      <div
                        className="h-full rounded-full bg-violet-500 transition-all group-hover:bg-violet-600"
                        style={{ width: `${Math.max(4, (d.count / data.maxDeptCount) * 100)}%` }}
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {(data.canAusencias || data.canFerias) && (
          // "Hoje" já aparece no cartão "Ausentes hoje" da linha acima — aqui só "Próximas".
          <AbsencesCard upcoming={data.upcomingAbsences} />
        )}
      </div>

      <div className="mb-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            <Cake size={16} className="text-stone-500 dark:text-stone-400" />
            Aniversários deste mês
          </h2>
          {data.monthlyEntries.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400">Sem aniversários este mês no seu âmbito.</p>
          ) : (
            <MonthlyAnniversariesList
              entries={data.monthlyEntries}
              alreadyCommentedKeys={data.alreadyCommentedMonthlyKeys}
              currentEmployeeId={currentEmployeeId}
              monthName={data.monthName}
              todayDay={data.todayDay}
            />
          )}
        </Card>

        {data.canAcessos && (
          <Card>
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
              <Activity size={16} className="text-stone-500 dark:text-stone-400" />
              Atividade recente (auditoria)
            </h2>
            {data.recentAudit.length === 0 ? (
              <p className="text-sm text-stone-500 dark:text-stone-400">Sem atividade registada.</p>
            ) : (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                {data.recentAudit.map((log) => {
                  const { sentence, color } = describeAuditLog(log);
                  return (
                    <li key={log.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="flex items-center gap-2">
                        <Badge color={color}>{log.user?.name ?? "Sistema"}</Badge>
                        <span className="text-stone-700 dark:text-stone-300">{sentence}</span>
                      </div>
                      <div className="shrink-0 text-right text-xs text-stone-500 dark:text-stone-400">
                        {formatDateTime(log.createdAt)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

function ColaboradorStatCards({ data }: { data: NonNullable<Awaited<ReturnType<typeof loadColaboradorDashboardData>>> }) {
  return (
    <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        label="Próximo turno"
        value={
          data.nextShift
            ? `${data.nextShift.date.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit" })}`
            : "—"
        }
        hint={data.nextShift ? `${data.nextShift.startTime} - ${data.nextShift.endTime}` : "Sem turnos publicados"}
        icon={CalendarClock}
        accent="violet"
        href="/escalas"
      />
      <StatCard
        label="Dias de férias disponíveis"
        value={data.feriasDisponiveis !== null ? data.feriasDisponiveis.toFixed(1) : "—"}
        icon={PalmtreeIcon}
        accent="amber"
        href="/ferias"
      />
      <StatCard
        label="Os meus pedidos pendentes"
        value={data.pendingAbsences}
        icon={FileSignature}
        accent="sky"
        href="/ausencias"
      />
      <StatCard
        label="Picagens por justificar"
        value={data.unjustifiedDeviations}
        icon={AlertTriangle}
        accent="rose"
        href="/picagens"
      />
    </div>
  );
}

function ColaboradorDashboardBody({ data }: { data: NonNullable<Awaited<ReturnType<typeof loadColaboradorDashboardData>>> }) {
  return (
    <>
      {data.mealStatus && (
        <Card className="mb-8">
          <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">Picagem de hoje</h2>
          <ClockWidget status={data.mealStatus} />
        </Card>
      )}

      <div className="mb-8">
        <AbsencesCard upcoming={data.upcomingAbsences} />
      </div>

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">Acesso rápido</h2>
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/picagens" variant="secondary">Registar picagem</LinkButton>
          <LinkButton href="/ausencias" variant="secondary">Pedir ausência</LinkButton>
          <LinkButton href="/horarios" variant="secondary">Ver horário</LinkButton>
          <LinkButton href="/contratos" variant="secondary">O meu contrato</LinkButton>
        </div>
      </Card>
    </>
  );
}
