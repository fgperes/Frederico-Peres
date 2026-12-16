"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Info } from "lucide-react";

// Legenda das cores/badges da grelha — por omissão fechada, para não
// ocupar espaço permanente no ecrã; abre só quando é preciso consultar.
export function CollapsibleLegend({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200"
      >
        <Info size={13} />
        Legenda
        <ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}
