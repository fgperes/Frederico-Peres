import {
  LayoutGrid,
  Users,
  Building2,
  CalendarClock,
  CalendarRange,
  Fingerprint,
  PalmtreeIcon,
  Plane,
  FileSignature,
  ShieldCheck,
  Banknote,
  BarChart3,
  ClipboardCheck,
  Stethoscope,
  GraduationCap,
  type LucideIcon,
} from "lucide-react";
import { accessFor, canRead, type Module, type Role } from "@/lib/roles";

export type NavItem = { href: string; label: string; module: Module; icon: LucideIcon };
export type NavGroup = { label: string; items: NavItem[] };

// Os 15 módulos soltos de antes agrupados em 6 secções — reduz o menu a
// algo que se varre de relance, sem mudar os destinos/permissões de cada
// item. Vive fora de nav.tsx (que é "use client") porque também é
// consumido no servidor por searchablePagesFor, chamado a partir de um
// Server Component (layout.tsx) — um módulo "use client" não pode expor
// uma função simples para ser chamada diretamente no servidor.
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Visão geral",
    items: [{ href: "/dashboard", label: "Dashboard", module: "recursos", icon: LayoutGrid }],
  },
  {
    label: "Pessoas",
    items: [
      { href: "/colaboradores", label: "Colaboradores", module: "recursos", icon: Users },
      { href: "/estrutura", label: "Estrutura Organizacional", module: "recursos", icon: Building2 },
      { href: "/acessos", label: "Perfis e Acessos", module: "acessos", icon: ShieldCheck },
    ],
  },
  {
    label: "Tempo & Presença",
    items: [
      { href: "/horarios", label: "Horários", module: "horarios", icon: CalendarClock },
      { href: "/escalas", label: "Escalas", module: "horarios", icon: CalendarRange },
      { href: "/picagens", label: "Picagens", module: "picagens", icon: Fingerprint },
      { href: "/ausencias", label: "Ausências", module: "ausencias", icon: PalmtreeIcon },
      { href: "/ferias", label: "Férias", module: "ferias", icon: Plane },
    ],
  },
  {
    label: "Remuneração",
    items: [
      { href: "/contratos", label: "Contratos", module: "contratos", icon: FileSignature },
      { href: "/payroll", label: "Payroll", module: "payroll", icon: Banknote },
    ],
  },
  {
    label: "Desempenho",
    items: [
      { href: "/avaliacoes", label: "Avaliações de Desempenho", module: "avaliacoes", icon: ClipboardCheck },
      { href: "/formacao", label: "Formação", module: "formacao", icon: GraduationCap },
      { href: "/relatorios", label: "Relatórios", module: "relatorios", icon: BarChart3 },
    ],
  },
  {
    label: "Saúde e Segurança",
    items: [{ href: "/medicina-trabalho", label: "Medicina do Trabalho", module: "medicina_trabalho", icon: Stethoscope }],
  },
];

export function isNavItemVisible(roles: Role[], item: NavItem): boolean {
  if (item.href === "/dashboard") return true;
  // "Contratos" é a lista/gestão de todos os perfis de contrato da
  // empresa — nunca scoped a "own" (ver /contratos). Um colaborador vê o
  // seu próprio contrato no separador "Contratos" da sua ficha, dentro de
  // Colaboradores, não aqui.
  if (item.href === "/contratos") return accessFor(roles, item.module) === "rw" || accessFor(roles, item.module) === "ro";
  return canRead(roles, item.module);
}

// Lista plana de páginas (grupo + item) visíveis para um conjunto de
// perfis — alimenta a pesquisa global da barra superior com os mesmos
// destinos e a mesma lógica de acesso do menu lateral.
export function searchablePagesFor(roles: Role[]): { href: string; label: string; keywords: string }[] {
  const pages: { href: string; label: string; keywords: string }[] = [];
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemVisible(roles, item)) pages.push({ href: item.href, label: item.label, keywords: group.label });
    }
  }
  return pages;
}
