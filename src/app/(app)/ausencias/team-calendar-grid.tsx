import { EmptyState } from "@/components/ui";

type Row = {
  employeeId: string;
  employeeName: string;
  status: string;
  startDate: Date;
  endDate: Date;
};

// Grelha tipo gantt do design (Ausencias2.dc.html): uma linha por
// colaborador, uma coluna por dia do mês, célula colorida consoante o
// estado — em vez da lista anterior, que não dava a mesma leitura visual
// de sobreposições/cobertura da equipa num relance.
export function TeamCalendarGrid({
  rows,
  monthStart,
  monthEnd,
}: {
  rows: Row[];
  monthStart: Date;
  monthEnd: Date;
}) {
  if (rows.length === 0) {
    return <EmptyState message="Sem ausências este mês." />;
  }

  const daysInMonth = monthEnd.getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const byEmployee = new Map<string, { name: string; days: Map<number, string> }>();
  for (const r of rows) {
    if (!byEmployee.has(r.employeeId)) {
      byEmployee.set(r.employeeId, { name: r.employeeName, days: new Map() });
    }
    const entry = byEmployee.get(r.employeeId)!;
    const cursor = new Date(Math.max(r.startDate.getTime(), monthStart.getTime()));
    const end = new Date(Math.min(r.endDate.getTime(), monthEnd.getTime()));
    while (cursor <= end) {
      entry.days.set(cursor.getDate(), r.status);
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const employees = Array.from(byEmployee.values()).sort((a, b) => a.name.localeCompare(b.name));

  const colorFor = (status: string | undefined, isWeekend: boolean) => {
    if (status === "APPROVED") return "bg-sky-500";
    if (status === "PENDING") return "bg-amber-500";
    if (isWeekend) return "bg-stone-200 dark:bg-stone-700";
    return "bg-stone-50 dark:bg-stone-800/60";
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0.5 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white pr-2 text-left font-medium text-stone-500 dark:bg-stone-900 dark:text-stone-400">
                Colaborador
              </th>
              {days.map((d) => (
                <th key={d} className="w-5 min-w-5 text-center font-normal text-stone-400 dark:text-stone-500">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {employees.map((e) => (
              <tr key={e.name}>
                <td className="sticky left-0 whitespace-nowrap bg-white pr-2 text-stone-700 dark:bg-stone-900 dark:text-stone-300">
                  {e.name}
                </td>
                {days.map((d) => {
                  const date = new Date(monthStart.getFullYear(), monthStart.getMonth(), d);
                  const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                  return (
                    <td key={d} className="p-0">
                      <div className={`h-4 w-5 rounded-sm ${colorFor(e.days.get(d), isWeekend)}`} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-stone-500 dark:text-stone-400">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-sky-500" /> Aprovado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-amber-500" /> Pendente de aprovação
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-stone-200 dark:bg-stone-700" /> Fim de semana / feriado
        </span>
      </div>
    </div>
  );
}
