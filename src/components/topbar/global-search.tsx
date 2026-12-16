"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export type SearchablePage = { href: string; label: string; keywords?: string };

// Pesquisa global simples: filtra as páginas/módulos a que o utilizador
// tem acesso (recebidos do servidor, já filtrados por perfil) e navega
// para a primeira correspondência ou para a selecionada. Atalho Ctrl/Cmd+K
// para focar sem tirar as mãos do teclado.
export function GlobalSearch({ pages }: { pages: SearchablePage[] }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const normalized = query.trim().toLowerCase();
  const results = normalized
    ? pages
        .filter(
          (p) =>
            p.label.toLowerCase().includes(normalized) ||
            p.keywords?.toLowerCase().includes(normalized)
        )
        .slice(0, 8)
    : [];

  function goTo(href: string) {
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
    router.push(href);
  }

  return (
    <div className="relative hidden w-full max-w-sm sm:block">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 dark:text-stone-500" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results.length > 0) goTo(results[0].href);
        }}
        placeholder="Pesquisar... (Ctrl K)"
        className="w-full rounded-lg border border-stone-300 bg-stone-50 py-1.5 pl-9 pr-3 text-sm text-stone-700 placeholder:text-stone-400 focus:border-violet-400 focus:bg-white focus:outline-none dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:placeholder:text-stone-500 dark:focus:bg-stone-900"
      />
      {open && results.length > 0 && (
        <div className="absolute left-0 top-full z-30 mt-1 w-full rounded-lg border border-stone-200 bg-white py-1 shadow-xl dark:border-stone-700 dark:bg-stone-900">
          {results.map((r) => (
            <button
              key={r.href}
              type="button"
              onMouseDown={() => goTo(r.href)}
              className="block w-full px-3 py-2 text-left text-sm text-stone-700 hover:bg-violet-50 hover:text-violet-700 dark:text-stone-300 dark:hover:bg-violet-500/10 dark:hover:text-violet-400"
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
