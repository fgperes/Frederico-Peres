"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type BulkApproveAction = () => Promise<{
  error?: string;
  approved: number;
  failed: { label: string; error: string }[];
}>;

// Botão "Aprovar tudo" do painel de Ações pendentes do Dashboard — reutiliza
// a mesma ação de servidor usada na aprovação individual (um pedido/período
// de cada vez, com as mesmas permissões e validações), só que em lote. Pede
// confirmação antes de avançar e mostra quantos ficaram aprovados e quais
// falharam (ex.: sem saldo), sem impedir os restantes.
export function ApproveAllButton({ action, itemLabel }: { action: BulkApproveAction; itemLabel: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ approved: number; failed: { label: string; error: string }[] } | null>(
    null
  );
  const router = useRouter();

  if (result) {
    return (
      <div className="text-xs text-stone-600 dark:text-stone-400">
        {result.approved > 0 && <p>{result.approved} aprovado(s).</p>}
        {result.failed.length > 0 && (
          <div className="mt-1 text-amber-700 dark:text-amber-400">
            {result.failed.length} não aprovado(s):
            <ul className="list-inside list-disc">
              {result.failed.map((f, i) => (
                <li key={i}>
                  {f.label}: {f.error}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2 text-xs">
        <span className="text-stone-600 dark:text-stone-400">Aprovar todos os {itemLabel}?</span>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await action();
              if (r.error) {
                setResult({ approved: 0, failed: [{ label: itemLabel, error: r.error }] });
              } else {
                setResult({ approved: r.approved, failed: r.failed });
              }
              router.refresh();
            })
          }
          className="rounded-md bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? "A aprovar..." : "Confirmar"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirming(false)}
          className="rounded-md border border-stone-300 px-2.5 py-1 font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
        >
          Cancelar
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
    >
      Aprovar tudo
    </button>
  );
}
