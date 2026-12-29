"use client";

import { usePathname } from "next/navigation";
import { NAV_GROUPS } from "@/components/nav-items";

// Agrupa Secção › Ecrã no topo de cada página, a partir do mesmo
// NAV_GROUPS do menu lateral — evita manter uma segunda lista de títulos
// por rota.
export function Breadcrumb() {
  const pathname = usePathname();
  let match: { groupLabel: string; itemLabel: string } | null = null;
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (pathname === item.href || pathname?.startsWith(item.href + "/")) {
        match = { groupLabel: group.label, itemLabel: item.label };
      }
    }
  }

  if (!match) return null;

  return (
    <div className="hidden min-w-0 items-center gap-1.5 text-sm md:flex">
      <span className="truncate text-stone-500 dark:text-stone-400">{match.groupLabel}</span>
      <span className="text-stone-300 dark:text-stone-700">›</span>
      <span className="truncate font-medium text-stone-900 dark:text-stone-100">{match.itemLabel}</span>
    </div>
  );
}
