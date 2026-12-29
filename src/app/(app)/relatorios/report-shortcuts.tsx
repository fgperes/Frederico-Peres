"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileBarChart } from "lucide-react";
import type { ReportCategory } from "@/lib/reports";

// Atalhos para cada relatório, agrupados por módulo — a proposta de UX/UI
// pede para se poder saltar logo para um relatório a partir de uma grelha
// categorizada, em vez de abrir sempre o <select> da lista completa.
export function ReportShortcuts({
  reportDefinitions,
  selectedKey,
  baseParams,
}: {
  reportDefinitions: { key: string; label: string; category: ReportCategory }[];
  selectedKey: string;
  baseParams: string;
}) {
  const [query, setQuery] = useState("");

  const hrefFor = (key: string) => {
    const usp = new URLSearchParams(baseParams);
    usp.set("report", key);
    return `/relatorios?${usp.toString()}`;
  };

  const groups = useMemo(() => {
    const byCategory = new Map<ReportCategory, { key: string; label: string }[]>();
    const q = query.trim().toLowerCase();
    for (const r of reportDefinitions) {
      if (q && !r.label.toLowerCase().includes(q)) continue;
      const arr = byCategory.get(r.category) ?? [];
      arr.push({ key: r.key, label: r.label });
      byCategory.set(r.category, arr);
    }
    return [...byCategory.entries()];
  }, [reportDefinitions, query]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <label htmlFor="report-search" className="sr-only">
          Pesquisar relatório
        </label>
        <input
          id="report-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Pesquisar relatório..."
          className="w-full max-w-sm rounded-lg border border-stone-300 px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-900"
        />
      </div>
      {groups.length === 0 ? (
        <p className="text-sm text-stone-500 dark:text-stone-400">Nenhum relatório corresponde à pesquisa.</p>
      ) : (
        groups.map(([category, items]) => (
          <div key={category} className="flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
              {category}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {items.map((item) => (
                <Link
                  key={item.key}
                  href={hrefFor(item.key)}
                  prefetch={false}
                  className={`flex items-center gap-2.5 rounded-xl border bg-white px-3.5 py-3 text-sm font-medium text-stone-900 hover:border-violet-300 dark:bg-stone-900 dark:text-stone-100 ${
                    item.key === selectedKey ? "border-violet-500" : "border-stone-200 dark:border-stone-800"
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                    <FileBarChart size={16} />
                  </span>
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
