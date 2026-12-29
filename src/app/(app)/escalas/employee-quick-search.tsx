"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export type QuickSearchEmployee = { id: string; name: string };

// Pesquisa de colaborador diretamente na barra (como no design), em vez de
// escondida dentro do painel "Filtro" — filtra pelo mesmo parâmetro
// employeeId que o painel já usa, por isso a grelha reage da mesma forma.
export function EmployeeQuickSearch({
  employees,
  basePath,
  view,
  week,
  month,
  filterQuery,
}: {
  employees: QuickSearchEmployee[];
  basePath: string;
  view: string;
  week?: string;
  month?: string;
  filterQuery: string;
}) {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);

  const matches = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q) return [];
    return employees.filter((e) => e.name.toLowerCase().includes(q)).slice(0, 8);
  }, [term, employees]);

  function selectEmployee(id: string) {
    const params = new URLSearchParams(filterQuery);
    params.set("view", view);
    if (view === "week" && week) params.set("week", week);
    if (view === "month" && month) params.set("month", month);
    params.append("employeeId", id);
    setTerm("");
    setOpen(false);
    router.push(`${basePath}?${params.toString()}`);
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-1.5 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm text-stone-500 focus-within:border-violet-400 dark:border-stone-700 dark:text-stone-400">
        <Search size={14} className="text-stone-400 dark:text-stone-500" />
        <input
          type="text"
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Pesquisar colaborador..."
          className="w-36 bg-transparent text-sm text-stone-700 outline-none placeholder:text-stone-400 dark:text-stone-200 dark:placeholder:text-stone-500"
        />
      </div>
      {open && matches.length > 0 && (
        <div className="absolute left-0 top-full z-30 mt-1 w-56 rounded-lg border border-stone-200 bg-white p-1 shadow-xl dark:border-stone-700 dark:bg-stone-900">
          {matches.map((e) => (
            <button
              key={e.id}
              type="button"
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => selectEmployee(e.id)}
              className="block w-full rounded-md px-2 py-1.5 text-left text-sm text-stone-700 hover:bg-stone-50 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              {e.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
