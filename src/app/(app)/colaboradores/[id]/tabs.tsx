"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Mesmas páginas de sempre, agora agrupadas por tema (Perfil / Relações
// contratuais / Tempo / Remuneração / Desenvolvimento / Documentos), como
// na proposta de UX/UI — sem remover nenhum separador nem funcionalidade,
// só uma segunda linha de sub-separadores dentro de cada grupo.
function buildGroups(employeeId: string) {
  return [
    {
      label: "Perfil",
      pages: [{ href: `/colaboradores/${employeeId}`, label: "Dados" }],
    },
    {
      label: "Relações contratuais",
      pages: [
        { href: `/colaboradores/${employeeId}/contratos`, label: "Contratos" },
        { href: `/colaboradores/${employeeId}/acessos`, label: "Perfis e Acessos" },
      ],
    },
    {
      label: "Tempo",
      pages: [
        { href: `/colaboradores/${employeeId}/ferias`, label: "Férias" },
        { href: `/colaboradores/${employeeId}/bolsa-horas`, label: "Bolsa de Horas" },
      ],
    },
    {
      label: "Remuneração",
      pages: [{ href: `/colaboradores/${employeeId}/payroll`, label: "Payroll" }],
    },
    {
      label: "Desenvolvimento",
      pages: [
        { href: `/colaboradores/${employeeId}/avaliacoes`, label: "Avaliações" },
        { href: `/colaboradores/${employeeId}/medicina-trabalho`, label: "Medicina do Trabalho" },
        { href: `/colaboradores/${employeeId}/formacao`, label: "Formação" },
      ],
    },
    {
      label: "Documentos",
      pages: [{ href: `/colaboradores/${employeeId}/anexos`, label: "Anexos" }],
    },
  ];
}

export function ColaboradorTabs({ employeeId }: { employeeId: string }) {
  const pathname = usePathname();
  const groups = buildGroups(employeeId);
  const activeGroup = groups.find((g) => g.pages.some((p) => p.href === pathname)) ?? groups[0];

  return (
    <div className="mb-6">
      <div className="flex flex-wrap gap-1 border-b border-stone-200 dark:border-stone-800">
        {groups.map((group) => {
          const active = group === activeGroup;
          return (
            <Link
              key={group.label}
              href={group.pages[0].href}
              className={`px-4 py-2 text-sm font-medium ${
                active
                  ? "border-b-2 border-violet-600 text-violet-700 dark:text-violet-400"
                  : "text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200"
              }`}
            >
              {group.label}
            </Link>
          );
        })}
      </div>
      {activeGroup.pages.length > 1 && (
        <div className="flex flex-wrap gap-1 border-b border-stone-100 pt-1 dark:border-stone-800/60">
          {activeGroup.pages.map((page) => {
            const active = pathname === page.href;
            return (
              <Link
                key={page.href}
                href={page.href}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  active
                    ? "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300"
                    : "text-stone-500 hover:bg-stone-100 hover:text-stone-700 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-200"
                }`}
              >
                {page.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
