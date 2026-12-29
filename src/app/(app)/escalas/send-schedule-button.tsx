"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { sendScheduleNotification, type SendScheduleState } from "./actions";

const initialState: SendScheduleState = {};

export function SendScheduleButton({
  employeeIds,
  weekLabel,
}: {
  employeeIds: string[];
  weekLabel: string;
}) {
  const [state, formAction, pending] = useActionState(sendScheduleNotification, initialState);

  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      {employeeIds.map((id) => (
        <input key={id} type="hidden" name="employeeId" value={id} />
      ))}
      <input type="hidden" name="weekLabel" value={weekLabel} />
      <button
        type="submit"
        disabled={pending || employeeIds.length === 0}
        title="Enviar aos colaboradores"
        className="flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
      >
        <Send size={14} />
        {pending ? "A enviar..." : "Enviar"}
      </button>
      {state.error && <p className="text-sm text-rose-700">{state.error}</p>}
      {state.result && (
        <p className="text-sm text-emerald-700">
          {state.result.sent} colaborador(es) notificado(s)
          {state.result.skipped > 0 && `, ${state.result.skipped} sem conta de acesso`}.
        </p>
      )}
    </form>
  );
}
