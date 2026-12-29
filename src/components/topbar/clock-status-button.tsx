"use client";

import { useEffect, useRef } from "react";
import { Clock } from "lucide-react";
import { ClockPanel } from "./clock-panel";
import type { MealStatus } from "@/lib/meal-rules";

const PHASE_LABELS: Record<MealStatus["phase"], string> = {
  NOT_CLOCKED_IN: "Por picar",
  WORKING: "A trabalhar",
  MEAL_AVAILABLE: "Pausa disponível",
  ON_MEAL: "Em pausa",
  AFTER_MEAL: "A trabalhar",
  CLOCKED_OUT: "Dia terminado",
};

// Estado de picagem sempre visível na topbar (pastilha + botão), tal como
// no design ("Pausa em falta" + "Registar picagem") — antes só um ícone de
// relógio sem texto. O painel que abre é o mesmo ClockWidget já existente.
export function ClockStatusButton({
  status,
  isOpen,
  onToggle,
  onClose,
}: {
  status: MealStatus;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  const label = status.showReminder ? "Pausa em falta" : PHASE_LABELS[status.phase];

  return (
    <div className="relative" ref={ref}>
      <div className="flex items-center gap-1.5">
        <span
          className={`hidden items-center rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${
            status.showReminder
              ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
              : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
          }`}
        >
          {label}
        </span>
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-700"
        >
          <Clock size={14} />
          Registar picagem
        </button>
      </div>

      {isOpen && (
        <div className="absolute right-0 z-40 mt-2 w-80 origin-top-right rounded-xl border border-stone-200 bg-white shadow-lg dark:border-stone-700 dark:bg-stone-900">
          <ClockPanel status={status} onNavigate={onClose} />
        </div>
      )}
    </div>
  );
}
