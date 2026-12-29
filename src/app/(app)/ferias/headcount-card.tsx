import { StatCard } from "@/components/ui";
import type { VacationHeadcount } from "@/lib/vacation";

export function VacationHeadcountCard({
  title,
  headcount,
}: {
  title?: string;
  headcount: VacationHeadcount;
}) {
  return (
    <div>
      {title && (
        <h3 className="mb-3 text-sm font-semibold text-stone-900 dark:text-stone-100">{title}</h3>
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Dias de férias do ano" value={headcount.entitled} />
        <StatCard
          label="Total (com ano anterior)"
          value={headcount.total}
          hint={headcount.carryOver > 0 ? `${headcount.entitled} + ${headcount.carryOver} transitados` : undefined}
        />
        <StatCard label="Marcados (aprovados)" value={`${headcount.marked} (${headcount.approved})`} />
        <StatCard
          label="Saldo"
          value={headcount.saldo}
          accent={headcount.saldo < 0 ? "rose" : "violet"}
        />
      </div>
    </div>
  );
}
