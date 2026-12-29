"use client";

import { useRouter } from "next/navigation";
import { DateField } from "@/components/date-field";

const FIELD_CLASS =
  "w-[108px] rounded-md border border-stone-300 px-2 py-1.5 text-xs dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100";

// "De"/"Até" na barra única, como no design. A grelha continua organizada
// por semana/mês (não por intervalo livre), por isso escolher uma data
// salta para a semana/mês que a contém — não recorta a grelha a um
// intervalo arbitrário.
export function PeriodDateJump({
  view,
  fromIso,
  toIso,
  basePath,
  filterQuery,
}: {
  view: "week" | "month";
  fromIso: string;
  toIso: string;
  basePath: string;
  filterQuery: string;
}) {
  const router = useRouter();

  function jump(dateIso: string) {
    if (!dateIso) return;
    const params = new URLSearchParams(filterQuery);
    params.set("view", view);
    if (view === "week") params.set("week", dateIso);
    else params.set("month", dateIso);
    router.push(`${basePath}?${params.toString()}`);
  }

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs text-stone-500 dark:text-stone-400">De</span>
      <DateField value={fromIso} onChange={jump} inputClassName={FIELD_CLASS} />
      <span className="text-xs text-stone-500 dark:text-stone-400">Até</span>
      <DateField value={toIso} onChange={jump} inputClassName={FIELD_CLASS} />
    </div>
  );
}
