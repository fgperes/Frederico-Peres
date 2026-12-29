import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { accessFor, canWrite } from "@/lib/roles";
import { redirect } from "next/navigation";
import { PageHeader, StatCard } from "@/components/ui";
import { CalendarClock, CalendarDays, Clock, AlertTriangle, CheckCircle2 } from "lucide-react";
import { MedicinaTrabalhoTabs } from "../tabs";
import { AgendamentoPanel } from "./agendamento-panel";
import { addDays } from "date-fns";

export default async function AgendamentoPage() {
  const user = await requireUser();
  const access = accessFor(user.roles, "medicina_trabalho");
  if (access === "own") redirect("/medicina-trabalho");
  if (access !== "rw" && access !== "ro") redirect("/dashboard");
  const canEdit = canWrite(user.roles, "medicina_trabalho");

  const [appointments, entities, employees] = await Promise.all([
    prisma.workMedicineAppointment.findMany({
      include: {
        employee: { select: { firstName: true, lastName: true } },
        entity: { select: { name: true } },
        address: { select: { address: true } },
      },
      orderBy: { scheduledAt: "desc" },
      take: 200,
    }),
    prisma.workMedicineEntity.findMany({
      where: { active: true },
      include: { addresses: { orderBy: { createdAt: "asc" } } },
      orderBy: { name: "asc" },
    }),
    prisma.employee.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, firstName: true, lastName: true },
      orderBy: { firstName: "asc" },
    }),
  ]);

  const now = new Date();
  const in30Days = addDays(now, 30);
  const examsNext30Days = appointments.filter(
    (a) => a.status === "AGENDADA" && a.scheduledAt >= now && a.scheduledAt < in30Days
  ).length;
  const toSchedule = appointments.filter((a) => a.status === "A_CONFIRMAR_REALIZACAO").length;
  const overdue = appointments.filter((a) => a.status !== "FECHADA" && a.scheduledAt < now).length;
  const apt = appointments.filter((a) => a.resultStatus === "APTO").length;

  // A tabela mostra os processos ainda em curso (não fechados) e só os 10
  // mais recentes já fechados — com centenas de fichas, listar tudo não é
  // utilizável; o histórico completo fica no relatório de Medicina do
  // Trabalho.
  const openAppointments = appointments.filter((a) => a.status !== "FECHADA");
  const closedAppointments = appointments.filter((a) => a.status === "FECHADA").slice(0, 10);
  const visibleAppointments = [...openAppointments, ...closedAppointments];

  return (
    <div>
      <PageHeader
        icon={CalendarClock}
        title="Medicina do Trabalho"
        description="Exames de admissão, periódicos e ocasionais; aptidão de cada colaborador."
      />
      <MedicinaTrabalhoTabs />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Exames nos próximos 30 dias" value={examsNext30Days} icon={CalendarDays} accent="violet" />
        <StatCard label="Por agendar" value={toSchedule} icon={Clock} accent="amber" />
        <StatCard label="Fichas em atraso" value={overdue} icon={AlertTriangle} accent="rose" />
        <StatCard label="Aptos" value={apt} icon={CheckCircle2} accent="emerald" />
      </div>

      <AgendamentoPanel
        canEdit={canEdit}
        entities={entities.map((e) => ({
          id: e.id,
          name: e.name,
          addresses: e.addresses.map((a) => ({ id: a.id, address: a.address })),
        }))}
        employees={employees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }))}
        initialAppointments={visibleAppointments.map((a) => ({
          id: a.id,
          employeeId: a.employeeId,
          employeeName: `${a.employee.firstName} ${a.employee.lastName}`,
          entityId: a.entityId,
          entityName: a.entity?.name ?? null,
          addressId: a.addressId,
          addressLabel: a.address?.address ?? null,
          scheduledAt: a.scheduledAt.toISOString(),
          status: a.status,
          resultStatus: a.resultStatus,
          resultNotes: a.resultNotes,
          resultDocumentName: a.resultDocumentName,
          resultDocumentData: a.resultDocumentData,
        }))}
      />
    </div>
  );
}
