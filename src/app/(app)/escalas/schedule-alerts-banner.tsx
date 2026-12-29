"use client";

import { useState } from "react";
import { ChevronDown, Moon, Users2, Clock, CalendarDays, Coffee, type LucideIcon } from "lucide-react";
import type { ScheduleAlert, ScheduleAlertType } from "@/lib/schedule-alerts";

const TYPE_META: Record<ScheduleAlertType, { label: string; icon: LucideIcon }> = {
  REST: { label: "Descanso insuficiente (< 11h)", icon: Moon },
  OVERLAP: { label: "Turnos sobrepostos", icon: Users2 },
  EXCESS_HOURS: { label: "Excesso de horas semanais", icon: Clock },
  DAILY_EXCESS_HOURS: { label: "Excesso de horas diárias (> 8h)", icon: Clock },
  CONSECUTIVE_DAYS: { label: "Dias seguidos sem folga", icon: CalendarDays },
  BREAK_MISSING: { label: "Pausa de almoço em falta (> 5h seguidas)", icon: Coffee },
};

// Resumo dos alertas detetados na vista atual. A criação/edição/movimento/
// cópia manual de turnos já bloqueia estas situações antes de gravar (ver
// escalas/actions.ts); este painel continua a servir para localizar na
// grelha turnos que ficaram não conformes por outra via (ex.: alteração
// posterior ao contrato do colaborador, ou geração automática por ciclo).
// Uma pastilha amarela por tipo de alerta (ex.: "Descanso insuficiente ·
// Ana Rocha ›"), tal como no design — em vez de um único acordeão "N
// alertas nesta vista". Cada pastilha expande, s pedido, a lista completa
// desse tipo (mesma informação que já existia, só reorganizada).
export function ScheduleAlertsBanner({ alerts }: { alerts: ScheduleAlert[] }) {
  const [openType, setOpenType] = useState<ScheduleAlertType | null>(null);
  if (alerts.length === 0) return null;

  const grouped = new Map<ScheduleAlertType, ScheduleAlert[]>();
  for (const a of alerts) {
    const arr = grouped.get(a.type) ?? [];
    arr.push(a);
    grouped.set(a.type, arr);
  }

  return (
    <div className="mb-4">
      <div className="flex flex-wrap gap-2">
        {[...grouped.entries()].map(([type, items]) => {
          const meta = TYPE_META[type];
          const Icon = meta.icon;
          const isOpen = openType === type;
          const firstExample = items[0]?.employeeName;
          return (
            <button
              key={type}
              type="button"
              onClick={() => setOpenType(isOpen ? null : type)}
              className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400"
            >
              <Icon size={12} />
              {meta.label}
              <span className="text-amber-600 dark:text-amber-500">
                · {items.length === 1 && firstExample ? firstExample : items.length}
              </span>
              <ChevronDown size={11} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
            </button>
          );
        })}
      </div>
      {openType && (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/60 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/5">
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-800 dark:text-amber-300">
            {(grouped.get(openType) ?? []).map((a, i) => (
              <li key={i}>{a.message}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
