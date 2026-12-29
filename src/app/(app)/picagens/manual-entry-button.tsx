"use client";

import { useActionState, useState } from "react";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui";
import { createManualEntryAction, type ManualEntryState } from "./actions";

const TYPE_OPTIONS = [
  { value: "CLOCK_IN", label: "Entrada" },
  { value: "CLOCK_OUT", label: "Saída" },
  { value: "BREAK_START", label: "Início Refeição" },
  { value: "BREAK_END", label: "Fim Refeição" },
];

export function ManualEntryButton({
  employees,
}: {
  employees: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<ManualEntryState, FormData>(
    async (_prev, formData) => {
      const result = await createManualEntryAction(_prev, formData);
      if (result.success) setOpen(false);
      return result;
    },
    {}
  );

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Correção manual
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title="Correção manual de picagem">
        <form action={formAction} className="space-y-4">
          {state.error && (
            <p className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-400">
              {state.error}
            </p>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700 dark:text-stone-300">
              Colaborador
            </label>
            <select
              name="employeeId"
              required
              className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
            >
              <option value="">Selecione...</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700 dark:text-stone-300">
              Tipo
            </label>
            <select
              name="type"
              required
              className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
            >
              {TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="mb-1 block text-sm font-medium text-stone-700 dark:text-stone-300">
                Data
              </label>
              <input
                type="date"
                name="date"
                required
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
              />
            </div>
            <div className="flex-1">
              <label className="mb-1 block text-sm font-medium text-stone-700 dark:text-stone-300">
                Hora
              </label>
              <input
                type="time"
                name="time"
                required
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
              />
            </div>
          </div>
          <Button type="submit" disabled={pending} className="w-full justify-center">
            {pending ? "A guardar..." : "Guardar"}
          </Button>
        </form>
      </Modal>
    </>
  );
}
