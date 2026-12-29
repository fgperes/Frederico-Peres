"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  UserRound,
  LogOut,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { AvatarImage } from "@/lib/avatars";
import { LogoMark, PeopleWordmark } from "@/components/brand/logo";
import { useMobileNav } from "@/components/mobile-nav-context";
import { NAV_GROUPS, isNavItemVisible, type NavItem } from "@/components/nav-items";

const SIDEBAR_STORAGE_KEY = "sidebar-collapsed";

// Recolhe/expande sem estado em React: tal como o ThemeToggle, alterna
// diretamente uma classe em <html> e persiste em localStorage — evita
// qualquer mismatch entre a renderização no servidor e a hidratação (o
// estado inicial é aplicado antes da hidratação por um script em
// src/app/layout.tsx).
function setSidebarCollapsed(collapsed: boolean) {
  document.documentElement.classList.toggle("sidebar-collapsed", collapsed);
  localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
}

export function Nav({
  roles,
  name,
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

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item: NavItem) => isNavItemVisible(roles, item)),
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

        <nav className="flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-3 py-3">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-0.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-600 lg:sidebar-collapsed:hidden">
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
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors lg:sidebar-collapsed:justify-center lg:sidebar-collapsed:px-0 ${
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

        {/* Rodapé numa só linha: avatar + nome/perfil (liga a /perfil) e,
            à parte, os botões de Perfil/Sair em ícone — mantém as mesmas
            duas ações, só mais compactas, tal como no design. */}
        <div className="border-t border-stone-200 p-3 dark:border-stone-800">
          <div className="flex items-center gap-2 lg:sidebar-collapsed:flex-col">
            <Link
              href="/perfil"
              className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1 hover:bg-stone-100 dark:hover:bg-stone-800 lg:sidebar-collapsed:flex-none"
            >
              <AvatarImage avatarKey={avatarKey} avatarImage={avatarImage} name={name} size={32} />
              <div className="min-w-0 lg:sidebar-collapsed:hidden">
                <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">{name}</p>
                <p className="truncate text-xs text-stone-500 dark:text-stone-400">
                  {roles.map((r) => ROLE_LABELS[r]).join(", ")}
                </p>
              </div>
            </Link>
            <div className="flex shrink-0 items-center gap-1 lg:sidebar-collapsed:hidden">
              <Link
                href="/perfil"
                title="Perfil"
                className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
              >
                <UserRound size={15} />
              </Link>
              <button
                onClick={() => signOut({ callbackUrl: "/login" })}
                title="Sair"
                className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
