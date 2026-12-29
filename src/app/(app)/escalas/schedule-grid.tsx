"use client";

import { useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Stethoscope } from "lucide-react";
import { isoDate } from "@/lib/dates";
import { shiftDurationHours } from "@/lib/schedule";
import { EmptyState } from "@/components/ui";
import { ShiftModal, type ShiftTemplateOption, type EditingShift } from "./shift-modal";
import { moveShiftAction, copyShiftAction } from "./actions";
import { useAlert } from "@/components/alert-dialog";

export type GridEmployee = {
  id: string;
  firstName: string;
  lastName: string;
  employeeNumber: string | null;
  weeklyHours: number;
  user?: { avatarKey: string | null; avatarImage: string | null } | null;
};

export type GridShift = {
  id: string;
  employeeId: string;
  date: Date;
  startTime: string;
  endTime: string;
  status: string;
  editedAfterPublish: boolean;
  shiftTemplateId: string | null;
  notes: string | null;
  shiftTemplate?: { name: string; color: string; breakMins: number } | null;
};

export type GridAbsence = {
  employeeId: string;
  date: Date;
  label: string;
  isVacation: boolean;
  isHoliday?: boolean;
};

export type CoverageDay = { dateIso: string; scheduled: number; recommended: number | null };

export type GridWorkMedicine = { employeeId: string; date: Date; time: string };

// Abreviatura fixa do dia da semana (getDay(): 0 = domingo) — não usa
// toLocaleDateString(..., { weekday: "short" }), cujo resultado depende dos
// dados de Intl instalados (pode devolver o nome completo nalguns
// ambientes), para garantir sempre "Seg", "Ter", ... como no design.
const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// Cor do turno consoante o período do dia (manhã/tarde) — tal como no
// design, que usa sempre as duas mesmas cores (violeta de manhã, azul à
// tarde), independentemente do modelo de turno. Turnos com alerta ficam a
// âmbar (com "*" no horário); rascunhos ficam no mesmo tom em claro, com
// contorno tracejado, em vez de um bloco cheio.
function chipTint(
  startHour: number,
  editedAfterPublish: boolean,
  published: boolean,
  hasAlert: boolean
): { bg: string; text: string; border: string; dashed: boolean } {
  if (hasAlert) {
    return { bg: "#fef3c7", text: "#92400e", border: "#f59e0b", dashed: !published };
  }
  if (editedAfterPublish) {
    return { bg: "#e11d48", text: "#ffffff", border: "#e11d48", dashed: false };
  }
  const base = startHour < 13 ? "#7c3aed" : "#2563eb"; // manhã: violeta · tarde: azul
  if (published) {
    return { bg: base, text: "#ffffff", border: base, dashed: false };
  }
  const r = parseInt(base.slice(1, 3), 16);
  const g = parseInt(base.slice(3, 5), 16);
  const b = parseInt(base.slice(5, 7), 16);
  return {
    bg: `rgba(${r}, ${g}, ${b}, 0.14)`,
    text: base,
    border: `rgba(${r}, ${g}, ${b}, 0.5)`,
    dashed: true,
  };
}

// "08:00"-"16:00" -> "08–16" (tal como no design); só mostra os minutos
// quando não são horas certas.
function formatShiftRange(startTime: string, endTime: string): string {
  const fmt = (t: string) => {
    const [h, m] = t.split(":");
    return m === "00" ? String(parseInt(h, 10)).padStart(2, "0") : t;
  };
  return `${fmt(startTime)}–${fmt(endTime)}`;
}

// Cor do bloco de ausência consoante o tipo — férias ficam sempre a ciano
// (módulo dedicado); para as restantes, deriva-se uma cor do nome do tipo
// para distinguir rapidamente baixas/formações de outras ausências, sem
// precisar de um campo novo no schema. Tons claros com texto escuro, tal
// como no design (nunca vermelho cheio).
function absenceBadgeColor(label: string, isVacation: boolean, isHoliday?: boolean): "cyan" | "rose" | "pink" | "amber" | "slate" {
  if (isVacation) return "cyan";
  if (isHoliday) return "amber";
  const l = label.toLowerCase();
  if (l.includes("baixa")) return "rose";
  if (l.includes("forma")) return "pink";
  return "slate";
}

function formatPlannedHours(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

type ModalState =
  | { mode: "create"; employeeId: string; employeeName: string; dateIso: string }
  | { mode: "edit"; employeeId: string; employeeName: string; shift: EditingShift }
  | null;

// Tabela partilhada pelas vistas de semana e de mês: colaboradores em
// linha (avatar, nome e total de horas planeadas no período visível,
// fixos à esquerda), datas em coluna. Dias com férias/ausência aprovada
// mostram essa informação; qualquer outro dia sem turno é folga — nunca
// fica em branco. Com permissão de escrita: arrastar um turno move-o,
// Ctrl/Alt copia-o; clicar numa folga cria um turno (vários dias de uma
// vez), clicar num turno existente edita-o (mesmo já publicado).
export function ScheduleGrid({
  employees,
  days,
  shifts,
  absences = [],
  holidayEntries = [],
  holidayDates,
  shiftTemplates = [],
  alertCells = new Set(),
  coverage,
  canEdit = false,
  workMedicine = [],
}: {
  employees: GridEmployee[];
  days: Date[];
  shifts: GridShift[];
  absences?: GridAbsence[];
  workMedicine?: GridWorkMedicine[];
  // Feriados por colaborador (nacionais para todos, regionais consoante o
  // local de trabalho) — mantidos à parte de `absences` para não bloquear
  // o botão de criar turno num feriado (muitos setores trabalham nesse
  // dia); só mudam o rótulo de "Folga" para "Feriado" e o cabeçalho da
  // coluna, nunca impedem marcar um turno.
  holidayEntries?: { employeeId: string; date: Date; label: string }[];
  holidayDates?: Map<string, string>;
  shiftTemplates?: ShiftTemplateOption[];
  alertCells?: Set<string>;
  coverage?: CoverageDay[];
  canEdit?: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [dropError, setDropError] = useState<string | null>(null);
  const { showAlert, dialog: alertDialog } = useAlert();
  const [modalState, setModalState] = useState<ModalState>(null);

  const shiftMap = new Map<string, GridShift>();
  for (const s of shifts) shiftMap.set(`${s.employeeId}_${isoDate(s.date)}`, s);

  const absenceMap = new Map<string, GridAbsence>();
  for (const a of absences) absenceMap.set(`${a.employeeId}_${isoDate(a.date)}`, a);

  const holidayCellMap = new Map<string, string>();
  for (const h of holidayEntries) holidayCellMap.set(`${h.employeeId}_${isoDate(h.date)}`, h.label);

  const workMedicineMap = new Map<string, string>();
  for (const wm of workMedicine) workMedicineMap.set(`${wm.employeeId}_${isoDate(wm.date)}`, wm.time);

  const plannedHoursByEmployee = new Map<string, number>();
  for (const s of shifts) {
    const hours = shiftDurationHours(s.startTime, s.endTime, s.shiftTemplate?.breakMins ?? 0);
    plannedHoursByEmployee.set(s.employeeId, (plannedHoursByEmployee.get(s.employeeId) ?? 0) + hours);
  }

  function handleDrop(e: DragEvent<HTMLTableCellElement>, targetEmployeeId: string, targetDateIso: string) {
    e.preventDefault();
    setDragOverKey(null);
    const raw = e.dataTransfer.getData("text/plain");
    if (!raw) return;
    let payload: { shiftId: string; employeeId: string; dateIso: string };
    try {
      payload = JSON.parse(raw);
    } catch {
      return;
    }
    if (payload.employeeId === targetEmployeeId && payload.dateIso === targetDateIso) return;

    const copy = e.ctrlKey || e.altKey;
    setDropError(null);
    startTransition(async () => {
      const result = copy
        ? await copyShiftAction(payload.shiftId, targetEmployeeId, targetDateIso)
        : await moveShiftAction(payload.shiftId, targetEmployeeId, targetDateIso);
      if (!result.ok) {
        setDropError(result.error);
        if (result.error.startsWith("Incumprimento legal")) {
          showAlert(result.error, "Incumprimento legal — corrija antes de guardar");
        }
        return;
      }
      router.refresh();
    });
  }

  if (employees.length === 0) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
        <EmptyState message="Sem colaboradores visíveis para os filtros selecionados." />
      </div>
    );
  }

  return (
    <div>
      {alertDialog}
      {dropError && (
        <p className="mb-2 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-400">
          {dropError}
        </p>
      )}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-[0_1px_3px_rgba(28,25,23,0.06)] dark:border-stone-800 dark:bg-stone-900">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-30 min-w-[240px] border-b border-r border-stone-200 bg-stone-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
                  Colaborador
                </th>
                {days.map((d, i) => {
                  const holidayLabel = holidayDates?.get(isoDate(d));
                  return (
                  <th
                    key={i}
                    title={holidayLabel}
                    className={`sticky top-0 z-20 min-w-[84px] border-b px-2 py-3 text-center text-xs font-semibold uppercase tracking-wide ${
                      holidayLabel
                        ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400"
                        : "border-stone-200 bg-stone-50 text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400"
                    }`}
                  >
                    <span className="normal-case">
                      {WEEKDAY_SHORT[d.getDay()]} {d.getDate()}
                    </span>
                    {holidayLabel && (
                      <div className="mt-0.5 truncate text-[9px] font-medium normal-case text-amber-700 dark:text-amber-400">
                        {holidayLabel}
                      </div>
                    )}
                  </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {employees.map((e, rowIdx) => {
                const planned = plannedHoursByEmployee.get(e.id) ?? 0;
                const employeeName = `${e.firstName} ${e.lastName}`;
                const rowBg =
                  rowIdx % 2 === 1 ? "bg-stone-50 dark:bg-stone-950" : "bg-white dark:bg-stone-900";
                return (
                  <tr key={e.id} className={rowBg}>
                    <td
                      className={`sticky left-0 z-10 border-b border-r border-stone-200 px-4 py-2.5 dark:border-stone-800 ${rowBg}`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-stone-900 dark:text-stone-100">{employeeName}</p>
                        <p className="text-xs text-stone-500 dark:text-stone-400">
                          {e.weeklyHours}h
                          <span className="text-stone-400 dark:text-stone-600"> · {formatPlannedHours(planned)} planeadas</span>
                        </p>
                      </div>
                    </td>
                    {days.map((d, i) => {
                      const dateIso = isoDate(d);
                      const key = `${e.id}_${dateIso}`;
                      const shift = shiftMap.get(key);
                      const absence = absenceMap.get(key);
                      const holidayLabel = holidayCellMap.get(key);
                      const workMedicineTime = workMedicineMap.get(key);
                      const hasAlert = alertCells.has(key);
                      const isDragOver = dragOverKey === key;
                      return (
                        <td
                          key={i}
                          onDragOver={
                            canEdit
                              ? (ev) => {
                                  ev.preventDefault();
                                  setDragOverKey(key);
                                }
                              : undefined
                          }
                          onDragLeave={canEdit ? () => setDragOverKey((k) => (k === key ? null : k)) : undefined}
                          onDrop={canEdit ? (ev) => handleDrop(ev, e.id, dateIso) : undefined}
                          className={`border-b border-stone-100 px-1.5 py-2 text-center align-middle dark:border-stone-800 ${
                            isDragOver ? "bg-violet-50 dark:bg-violet-500/10" : ""
                          }`}
                        >
                          <div className="relative">
                            {workMedicineTime && (
                              <span
                                className="absolute -top-1 -right-1 z-10 text-teal-600 dark:text-teal-400"
                                title={`Medicina do trabalho às ${workMedicineTime}`}
                              >
                                <Stethoscope size={11} />
                              </span>
                            )}
                            {shift ? (
                              <ShiftChip
                                shift={shift}
                                hasAlert={hasAlert}
                                draggable={canEdit}
                                onDragStart={(ev) => {
                                  ev.dataTransfer.setData(
                                    "text/plain",
                                    JSON.stringify({ shiftId: shift.id, employeeId: e.id, dateIso })
                                  );
                                  ev.dataTransfer.effectAllowed = "copyMove";
                                }}
                                onClick={
                                  canEdit
                                    ? () =>
                                        setModalState({
                                          mode: "edit",
                                          employeeId: e.id,
                                          employeeName,
                                          shift: {
                                            id: shift.id,
                                            startTime: shift.startTime,
                                            endTime: shift.endTime,
                                            shiftTemplateId: shift.shiftTemplateId,
                                            notes: shift.notes,
                                            status: shift.status,
                                            editedAfterPublish: shift.editedAfterPublish,
                                          },
                                        })
                                    : undefined
                                }
                              />
                            ) : absence ? (
                              <AbsenceBlock
                                label={absence.label}
                                colorKey={absenceBadgeColor(absence.label, absence.isVacation, absence.isHoliday)}
                              />
                            ) : holidayLabel ? (
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={
                                  canEdit
                                    ? () => setModalState({ mode: "create", employeeId: e.id, employeeName, dateIso })
                                    : undefined
                                }
                                className={`flex h-7 w-full items-center justify-center rounded-md px-1 text-[10px] font-medium leading-tight text-amber-700 dark:text-amber-400 ${
                                  canEdit
                                    ? "cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-500/10"
                                    : "cursor-default"
                                }`}
                                title={canEdit ? `Feriado — ${holidayLabel} — clique para criar turno` : holidayLabel}
                              >
                                <span className="truncate">{holidayLabel}</span>
                              </button>
                            ) : canEdit ? (
                              <button
                                type="button"
                                onClick={() => setModalState({ mode: "create", employeeId: e.id, employeeName, dateIso })}
                                className="group mx-auto flex h-7 max-w-[110px] w-full items-center justify-center gap-1 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-400 hover:border-violet-300 hover:text-violet-500 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-500 dark:hover:border-violet-500/40 dark:hover:text-violet-400"
                                title="Folga — clique para criar turno"
                              >
                                <Plus size={12} className="opacity-0 transition-opacity group-hover:opacity-100" />
                                <span>Folga</span>
                              </button>
                            ) : (
                              <div className="mx-auto flex h-7 max-w-[110px] items-center justify-center rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-400 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-500">
                                Folga
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            {coverage && coverage.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-stone-200 bg-stone-50/80 dark:border-stone-800 dark:bg-stone-900/80">
                  <td className="sticky left-0 z-10 bg-inherit px-4 py-2 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                    Cobertura prevista
                  </td>
                  {coverage.map((c) => {
                    const short = c.recommended != null && c.scheduled < c.recommended;
                    return (
                      <td key={c.dateIso} className="px-1.5 py-2 text-center text-xs">
                        <span className={short ? "font-semibold text-rose-600 dark:text-rose-400" : "text-stone-600 dark:text-stone-400"}>
                          {c.scheduled}
                        </span>
                        <span className="text-stone-400 dark:text-stone-600">/{c.recommended ?? "—"}</span>
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {modalState && (
        <ShiftModal
          open
          onClose={() => setModalState(null)}
          employeeId={modalState.employeeId}
          employeeName={modalState.employeeName}
          visibleDays={days}
          initialDateIso={modalState.mode === "create" ? modalState.dateIso : undefined}
          existingShift={modalState.mode === "edit" ? modalState.shift : undefined}
          shiftTemplates={shiftTemplates}
        />
      )}
    </div>
  );
}

function ShiftChip({
  shift,
  hasAlert,
  draggable,
  onDragStart,
  onClick,
}: {
  shift: GridShift;
  hasAlert: boolean;
  draggable: boolean;
  onDragStart: (e: DragEvent<HTMLDivElement>) => void;
  onClick?: () => void;
}) {
  const published = shift.status === "PUBLISHED";
  const startHour = parseInt(shift.startTime.split(":")[0], 10);
  const tint = chipTint(startHour, shift.editedAfterPublish, published, hasAlert);
  const statusLabel = hasAlert
    ? "Turno com alerta — ver resumo acima da grelha"
    : shift.editedAfterPublish
      ? "Publicado — alterado após publicação"
      : published
        ? "Publicado"
        : "Rascunho — ainda por publicar";
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      draggable={draggable}
      onDragStart={onDragStart}
      onClick={onClick}
      onKeyDown={onClick ? (e) => (e.key === "Enter" || e.key === " ") && onClick() : undefined}
      className={`relative mx-auto flex h-7 max-w-[110px] w-full items-center justify-center rounded-lg px-2 text-center ${
        onClick ? "cursor-pointer" : ""
      } ${draggable ? "cursor-grab active:cursor-grabbing" : ""}`}
      style={{ backgroundColor: tint.bg, border: `1.5px ${tint.dashed ? "dashed" : "solid"} ${tint.border}` }}
      title={statusLabel}
    >
      <span className="text-[12px] font-semibold" style={{ color: tint.text }}>
        {formatShiftRange(shift.startTime, shift.endTime)}
        {hasAlert ? "*" : ""}
      </span>
    </div>
  );
}

// Bloco cheio para ausências/férias/baixa/formação — mesma linguagem visual
// dos turnos (bloco de cor sólida), em vez do badge arredondado pequeno
// usado na legenda. Tons claros com texto escuro, tal como no design.
const ABSENCE_BLOCK_COLORS: Record<"cyan" | "rose" | "pink" | "amber" | "slate", { bg: string; text: string }> = {
  cyan: { bg: "#cffafe", text: "#155e75" },
  rose: { bg: "#ffe4e6", text: "#9f1239" },
  pink: { bg: "#fce7f3", text: "#9d174d" },
  amber: { bg: "#fef3c7", text: "#92400e" },
  slate: { bg: "#e7e5e4", text: "#44403c" },
};

function AbsenceBlock({ label, colorKey }: { label: string; colorKey: "cyan" | "rose" | "pink" | "amber" | "slate" }) {
  const c = ABSENCE_BLOCK_COLORS[colorKey];
  return (
    <div
      className="mx-auto flex h-7 max-w-[110px] items-center justify-center rounded-lg px-2 text-[11px] font-medium"
      style={{ backgroundColor: c.bg, color: c.text }}
      title={label}
    >
      <span className="truncate">{label}</span>
    </div>
  );
}
