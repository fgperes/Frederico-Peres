"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteCycle } from "./actions";
import { useConfirm } from "@/components/confirm-dialog";

export function DeleteCycleButton({
  cycleId,
  cycleName,
  redirectAfterDelete = false,
  asLink = false,
}: {
  cycleId: string;
  cycleName: string;
  // A página de detalhe do ciclo deixa de fazer sentido depois de apagado —
  // navega de volta para a lista. Nas listas (ciclos ou modelos) já estamos
  // lá, a linha desaparece sozinha com a revalidação da Server Action.
  redirectAfterDelete?: boolean;
  // Nas tabelas de ciclos, a ação aparece como texto ("Apagar ciclo") ao
  // lado de "Abrir", em vez do botão-ícone usado na página de detalhe.
  asLink?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const { confirm, dialog } = useConfirm();

  async function handleDelete() {
    if (!(await confirm(`Apagar "${cycleName}"? Esta ação não pode ser desfeita.`))) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteCycle(cycleId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (redirectAfterDelete) router.push("/horarios/ciclos");
    });
  }

  return (
    <div className="relative inline-block">
      {dialog}
      {asLink ? (
        <button
          type="button"
          onClick={handleDelete}
          disabled={pending}
          className="text-xs font-medium text-rose-600 hover:underline disabled:opacity-60 dark:text-rose-400"
        >
          Apagar ciclo
        </button>
      ) : (
        <button
          type="button"
          onClick={handleDelete}
          disabled={pending}
          title="Apagar ciclo"
          className="rounded-md p-2 text-stone-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60 dark:text-stone-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
        >
          <Trash2 size={16} />
        </button>
      )}
      {error && (
        <p className="absolute right-0 top-full z-10 mt-1 w-64 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700 shadow-md dark:bg-rose-500/10 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
