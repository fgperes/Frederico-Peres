"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Info } from "lucide-react";

// Legenda das cores/badges da grelha — por omissão fechada, para não
// ocupar espaço permanente no ecrã; abre só quando é preciso consultar.
export function CollapsibleLegend({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
      >
        <Info size={13} />
        Legenda
        <ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-30 mt-1 w-80 rounded-lg border border-stone-200 bg-white p-3 shadow-xl dark:border-stone-700 dark:bg-stone-900">
            {children}
          </div>
        </>
      )}
    </div>
  );
}
