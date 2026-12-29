"use client";

import { Fragment, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Users, Trash2, GraduationCap } from "lucide-react";
import { Card, Badge, Button, EmptyState } from "@/components/ui";
import { useConfirm } from "@/components/confirm-dialog";
import { deleteTraining } from "../actions";
import { TrainingModal } from "./training-modal";
import { EnrollModal } from "./enroll-modal";

type Modality = { id: string; code: string; description: string; active: boolean };
type EntityOption = { id: string; name: string };
type EmployeeOption = { id: string; name: string };

export type TrainingRow = {
  id: string;
  name: string;
  modalityLabel: string;
  entityName: string | null;
  description: string | null;
  totalHours: number;
  firstDate: string | null;
  lastDate: string | null;
  sessionCount: number;
  enrolledEmployeeIds: string[];
  enrolledNames: string[];
};

function trainingStatus(
  firstDate: string | null,
  lastDate: string | null
): { label: string; color: "slate" | "blue" | "green" } {
  if (!firstDate) return { label: "Sem data", color: "slate" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(firstDate);
  const end = lastDate ? new Date(lastDate) : start;
  if (today < start) return { label: "Agendada", color: "blue" };
  if (today > end) return { label: "Concluída", color: "green" };
  return { label: "Em curso", color: "blue" };
}

export function FormacoesPanel({
  canEdit,
  modalities,
  entities,
  employees,
  initialTrainings,
}: {
  canEdit: boolean;
  modalities: Modality[];
  entities: EntityOption[];
  employees: EmployeeOption[];
  initialTrainings: TrainingRow[];
}) {
  const [showTrainingModal, setShowTrainingModal] = useState(false);
  const [enrolling, setEnrolling] = useState<TrainingRow | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useConfirm();

  async function handleDelete(training: TrainingRow) {
    const ok = await confirm(
      `Tem a certeza que quer eliminar "${training.name}"? Os colaboradores inscritos perdem as horas associadas a esta formação.`,
      { title: "Eliminar formação", confirmLabel: "Eliminar" }
    );
    if (!ok) return;
    startTransition(async () => {
      await deleteTraining(training.id);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {canEdit && (
        <div className="flex justify-end">
          <Button onClick={() => setShowTrainingModal(true)}>
            <Plus size={15} /> Nova formação
          </Button>
        </div>
      )}

      {initialTrainings.length === 0 ? (
        <Card>
          <EmptyState icon={GraduationCap} message="Sem formações registadas." />
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs text-stone-500 dark:border-stone-800 dark:text-stone-400">
                <th className="px-4 py-3 font-medium">Formação</th>
                <th className="px-4 py-3 font-medium">Entidade</th>
                <th className="px-4 py-3 font-medium">Modalidade</th>
                <th className="px-4 py-3 font-medium">Data</th>
                <th className="px-4 py-3 font-medium">Horas</th>
                <th className="px-4 py-3 font-medium">Participantes</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                {canEdit && <th className="px-4 py-3 font-medium">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
              {initialTrainings.map((t) => {
                const status = trainingStatus(t.firstDate, t.lastDate);
                const expanded = expandedId === t.id;
                return (
                  <Fragment key={t.id}>
                  <tr>
                    <td className="px-4 py-3">
                      <p className="font-medium text-stone-900 dark:text-stone-100">{t.name}</p>
                      {t.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-stone-500 dark:text-stone-400">{t.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-stone-600 dark:text-stone-300">{t.entityName ?? "—"}</td>
                    <td className="px-4 py-3 text-stone-600 dark:text-stone-300">{t.modalityLabel}</td>
                    <td className="px-4 py-3 text-stone-600 dark:text-stone-300">
                      {t.firstDate
                        ? `${new Date(t.firstDate).toLocaleDateString("pt-PT")}${
                            t.lastDate && t.lastDate !== t.firstDate
                              ? ` a ${new Date(t.lastDate).toLocaleDateString("pt-PT")}`
                              : ""
                          }`
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge color="blue">{t.totalHours}h</Badge>
                    </td>
                    <td className="px-4 py-3 text-stone-600 dark:text-stone-300">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : t.id)}
                        disabled={t.enrolledNames.length === 0}
                        className="inline-flex items-center gap-1.5 disabled:cursor-default"
                      >
                        <Users size={13} />
                        {t.enrolledNames.length}
                        {t.enrolledNames.length > 0 && (
                          <span className="text-xs text-violet-700 underline dark:text-violet-400">
                            {expanded ? "ocultar" : "ver"}
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <Badge color={status.color}>{status.label}</Badge>
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3">
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => setEnrolling(t)}
                            className="text-xs font-medium text-violet-700 hover:underline dark:text-violet-400"
                          >
                            Associar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(t)}
                            disabled={pending}
                            title="Eliminar formação"
                            className="text-stone-400 hover:text-rose-600 disabled:opacity-60 dark:hover:text-rose-400"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                  {expanded && (
                    <tr className="bg-stone-50/60 dark:bg-stone-800/40">
                      <td colSpan={canEdit ? 8 : 7} className="px-4 py-3 text-xs text-stone-600 dark:text-stone-300">
                        <span className="font-medium text-stone-700 dark:text-stone-200">Participantes: </span>
                        {t.enrolledNames.join(", ")}
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {canEdit && (
        <TrainingModal
          open={showTrainingModal}
          onClose={() => setShowTrainingModal(false)}
          modalities={modalities}
          entities={entities}
        />
      )}

      {canEdit && enrolling && (
        <EnrollModal
          open={true}
          onClose={() => setEnrolling(null)}
          trainingId={enrolling.id}
          trainingName={enrolling.name}
          employees={employees}
          initialEnrolledIds={enrolling.enrolledEmployeeIds}
        />
      )}

      {confirmDialog}
    </div>
  );
}
