"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

// Secção retrátil para formulários longos (Novo Colaborador, Ficha do
// Colaborador) — a primeira aberta por omissão, as restantes fechadas,
// com a contagem de campos no cabeçalho, como na proposta de UX/UI.
// Os campos lá dentro continuam sempre no DOM (display:none quando
// fechada), por isso o submit do formulário não perde nenhum valor.
export function CollapsibleSection({
  title,
  fieldCount,
  defaultOpen = false,
  children,
}: {
  title: string;
  fieldCount?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-lg border border-stone-200 dark:border-stone-800">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
          {title}
          {typeof fieldCount === "number" && (
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-500 dark:bg-stone-800 dark:text-stone-400">
              {fieldCount} campos
            </span>
          )}
        </span>
        <ChevronDown
          size={16}
          className={`text-stone-400 transition-transform dark:text-stone-500 ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div className={open ? "border-t border-stone-200 p-4 dark:border-stone-800" : "hidden"}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
      </div>
    </section>
  );
}
