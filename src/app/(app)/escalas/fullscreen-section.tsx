"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize, Minimize } from "lucide-react";

// Envolve a grelha com um botão de ecrã inteiro (Fullscreen API) — útil
// para rever/editar escalas com muitas linhas sem o resto da aplicação à
// volta. Sincroniza o estado também quando se sai com Esc.
export function FullscreenSection({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    function onChange() {
      setIsFullscreen(document.fullscreenElement === ref.current);
    }
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggle() {
    if (!ref.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await ref.current.requestFullscreen();
    }
  }

  return (
    <div ref={ref} className={isFullscreen ? "overflow-y-auto bg-white p-4 dark:bg-stone-950" : ""}>
      <div className="mb-1 flex justify-end">
        {/* Não está no design — ícone discreto, sem rótulo, em vez de botão
            com texto. */}
        <button
          type="button"
          onClick={toggle}
          title={isFullscreen ? "Sair de ecrã inteiro" : "Ecrã inteiro"}
          className="flex h-7 w-7 items-center justify-center rounded-md text-stone-400 hover:bg-stone-100 hover:text-stone-600 dark:text-stone-500 dark:hover:bg-stone-800 dark:hover:text-stone-300"
        >
          {isFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
        </button>
      </div>
      {children}
    </div>
  );
}
