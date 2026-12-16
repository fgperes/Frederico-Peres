"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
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
  UserRound,
  LogOut,
  Banknote,
  BarChart3,
  ClipboardCheck,
  Stethoscope,
  GraduationCap,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from "lucide-react";
import { accessFor, canRead, ROLE_LABELS, type Module, type Role } from "@/lib/roles";
import { AvatarImage } from "@/lib/avatars";
import { LogoMark, PeopleWordmark } from "@/components/brand/logo";
import { useMobileNav } from "@/components/mobile-nav-context";

const SIDEBAR_STORAGE_KEY = "sidebar-collapsed";

type NavItem = { href: string; label: string; module: Module; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };

// Os 15 módulos soltos de antes agrupados em 6 secções — reduz o menu a
// algo que se varre de relance, sem mudar os destinos/permissões de cada
// item (mesma lógica de visibleItems abaixo, só reorganizada em grupos).
const NAV_GROUPS: NavGroup[] = [
  {
    label: "Visão geral",
    items: [{ href: "/dashboard", label: "Dashboard", module: "recursos", icon: LayoutGrid }],
  },
  {
    label: "Pessoas",
    items: [
      { href: "/colaboradores", label: "Colaboradores", module: "recursos", icon: Users },
      { href: "/estrutura", label: "Estrutura Organizacional", module: "recursos", icon: Building2 },
      { href: "/contratos", label: "Contratos", module: "contratos", icon: FileSignature },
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
    items: [{ href: "/payroll", label: "Payroll", module: "payroll", icon: Banknote }],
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
    label: "Saúde",
    items: [{ href: "/medicina-trabalho", label: "Medicina do Trabalho", module: "medicina_trabalho", icon: Stethoscope }],
  },
];

// Recolhe/expande sem estado em React: tal como o ThemeToggle, alterna
// diretamente uma classe em <html> e persiste em localStorage — evita
// qualquer mismatch entre a renderização no servidor e a hidratação (o
// estado inicial é aplicado antes da hidratação por um script em
// src/app/layout.tsx).
function setSidebarCollapsed(collapsed: boolean) {
  document.documentElement.classList.toggle("sidebar-collapsed", collapsed);
  localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
}

// Lista plana de páginas (grupo + item) visíveis para um conjunto de
// perfis — alimenta a pesquisa global da barra superior com os mesmos
// destinos e a mesma lógica de acesso do menu lateral.
export function searchablePagesFor(roles: Role[]): { href: string; label: string; keywords: string }[] {
  const pages: { href: string; label: string; keywords: string }[] = [];
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      const visible =
        item.href === "/dashboard"
          ? true
          : item.href === "/contratos"
            ? accessFor(roles, item.module) === "rw" || accessFor(roles, item.module) === "ro"
            : canRead(roles, item.module);
      if (visible) pages.push({ href: item.href, label: item.label, keywords: group.label });
    }
  }
  return pages;
}

export function Nav({
  roles,
  name,
  email,
  avatarKey,
  avatarImage,
}: {
  roles: Role[];
  name: string;
  email: string;
  avatarKey: string | null;
  avatarImage: string | null;
}) {
  const pathname = usePathname();
  const { isOpen, close } = useMobileNav();

  function isVisible(item: NavItem): boolean {
    if (item.href === "/dashboard") return true;
    // "Contratos" é a lista/gestão de todos os perfis de contrato da
    // empresa — nunca scoped a "own" (ver /contratos). Um colaborador vê o
    // seu próprio contrato no separador "Contratos" da sua ficha, dentro de
    // Colaboradores, não aqui.
    if (item.href === "/contratos") return accessFor(roles, item.module) === "rw" || accessFor(roles, item.module) === "ro";
    return canRead(roles, item.module);
  }

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(isVisible),
  })).filter((group) => group.items.length > 0);

  // Fecha a gaveta automaticamente ao navegar (ecrãs pequenos).
  useEffect(() => {
    close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={close}
          aria-hidden="true"
        />
      )}
      <div
        className={`fixed inset-y-0 left-0 z-50 flex h-full w-72 max-w-[85vw] shrink-0 -translate-x-full flex-col border-r border-stone-200 bg-white transition-transform duration-200 ease-out dark:border-stone-800 dark:bg-stone-900 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-64 lg:max-w-none lg:translate-x-0 lg:transition-[width] lg:sidebar-collapsed:w-[76px] ${
          isOpen ? "translate-x-0" : ""
        }`}
      >
        <div className="flex items-center gap-2.5 border-b border-stone-200 px-5 py-4 dark:border-stone-800 lg:sidebar-collapsed:flex-col lg:sidebar-collapsed:gap-2 lg:sidebar-collapsed:px-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-600/30">
            <LogoMark className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 lg:sidebar-collapsed:hidden">
            <PeopleWordmark className="block truncate text-sm leading-tight text-stone-900 dark:text-stone-100" />
            <p className="truncate text-xs font-semibold uppercase tracking-wide leading-tight text-stone-400 dark:text-stone-500">
              SGRH
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar menu"
            className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800 lg:hidden"
          >
            <X size={18} />
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            aria-label="Recolher menu"
            title="Recolher menu"
            className="hidden shrink-0 rounded-md p-1.5 text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800 lg:flex lg:sidebar-collapsed:hidden"
          >
            <PanelLeftClose size={18} />
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expandir menu"
            title="Expandir menu"
            className="hidden shrink-0 rounded-md p-1.5 text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800 lg:sidebar-collapsed:flex"
          >
            <PanelLeftOpen size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-3 py-4">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-600 lg:sidebar-collapsed:hidden">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active =
                    pathname === item.href || pathname.startsWith(item.href + "/");
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      title={item.label}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:sidebar-collapsed:justify-center lg:sidebar-collapsed:px-0 ${
                        active
                          ? "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400"
                          : "text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100"
                      }`}
                    >
                      <Icon size={17} strokeWidth={2} className={`shrink-0 ${active ? "text-violet-600 dark:text-violet-400" : "text-stone-500"}`} />
                      <span className="lg:sidebar-collapsed:hidden">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-stone-200 p-4 dark:border-stone-800">
          <div className="mb-3 flex items-center gap-2.5 lg:sidebar-collapsed:justify-center">
            <AvatarImage avatarKey={avatarKey} avatarImage={avatarImage} name={name} size={36} />
            <div className="min-w-0 lg:sidebar-collapsed:hidden">
              <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">{name}</p>
              <p className="truncate text-xs text-stone-500 dark:text-stone-400">{email}</p>
            </div>
          </div>
          <p className="mb-3 truncate text-xs text-stone-500 dark:text-stone-400 lg:sidebar-collapsed:hidden">
            {roles.map((r) => ROLE_LABELS[r]).join(", ")}
          </p>
          <div className="flex gap-2 lg:sidebar-collapsed:flex-col">
            <Link
              href="/perfil"
              title="Perfil"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-300 px-2 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              <UserRound size={14} />
              <span className="lg:sidebar-collapsed:hidden">Perfil</span>
            </Link>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              title="Sair"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-300 px-2 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              <LogOut size={14} />
              <span className="lg:sidebar-collapsed:hidden">Sair</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
