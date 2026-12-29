function sumMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

// Resumo do período visível — turnos em rascunho/publicados e horas
// planeadas, ao lado da grelha (espelha o painel "Resumo da semana" da
// proposta de UX/UI, com os turnos já carregados para a grelha, sem outra
// chamada à base de dados).
export function PeriodSummary({ shifts }: { shifts: { status: string; startTime: string; endTime: string }[] }) {
  const draftCount = shifts.filter((s) => s.status === "DRAFT").length;
  const publishedCount = shifts.filter((s) => s.status === "PUBLISHED").length;
  const totalMinutes = shifts.reduce((sum, s) => sum + sumMinutes(s.startTime, s.endTime), 0);
  const totalHours = Math.round(totalMinutes / 6) / 10;

  return (
    <aside className="flex w-full flex-col gap-2.5 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900 lg:w-[280px] lg:shrink-0">
      <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Resumo do período</h2>
      <div className="flex items-center justify-between text-sm">
        <span className="text-stone-500 dark:text-stone-400">Turnos em rascunho</span>
        <span className="font-semibold text-stone-900 dark:text-stone-100">{draftCount}</span>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-stone-500 dark:text-stone-400">Turnos publicados</span>
        <span className="font-semibold text-stone-900 dark:text-stone-100">{publishedCount}</span>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-stone-500 dark:text-stone-400">Horas planeadas</span>
        <span className="font-semibold text-stone-900 dark:text-stone-100">{totalHours}h</span>
      </div>
      <p className="mt-1 text-xs text-stone-400 dark:text-stone-600">
        Clique numa célula da grelha para editar o turno desse dia. A coluna de nomes e o cabeçalho ficam fixos ao
        percorrer a grelha, para não perder a referência com muitos colaboradores.
      </p>
    </aside>
  );
}
