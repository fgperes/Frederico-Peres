"use client";

import { useState } from "react";

type Mode = "light" | "dark";

function currentMode(): Mode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function applyMode(mode: Mode) {
  document.documentElement.classList.toggle("dark", mode === "dark");
  localStorage.setItem("sgrh-theme", mode);
}

export function AppearanceToggle() {
  const [mode, setMode] = useState<Mode>(currentMode);

  function pick(next: Mode) {
    setMode(next);
    applyMode(next);
  }

  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => pick("light")}
        suppressHydrationWarning
        className={`rounded-lg border px-4 py-1.5 text-sm font-medium transition ${
          mode === "light"
            ? "border-violet-600 bg-violet-50 text-violet-700 dark:border-violet-500 dark:bg-violet-500/10 dark:text-violet-300"
            : "border-stone-300 text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
        }`}
      >
        Claro
      </button>
      <button
        type="button"
        onClick={() => pick("dark")}
        suppressHydrationWarning
        className={`rounded-lg border px-4 py-1.5 text-sm font-medium transition ${
          mode === "dark"
            ? "border-violet-600 bg-violet-50 text-violet-700 dark:border-violet-500 dark:bg-violet-500/10 dark:text-violet-300"
            : "border-stone-300 text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
        }`}
      >
        Escuro
      </button>
    </div>
  );
}
