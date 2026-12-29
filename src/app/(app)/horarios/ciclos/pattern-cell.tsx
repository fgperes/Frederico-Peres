"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ShiftTemplate } from "@prisma/client";

function shortTime(time: string) {
  return time.endsWith(":00") ? time.slice(0, time.indexOf(":")) : time;
}

export function shiftLabel(template: ShiftTemplate) {
  return `${template.name} ${shortTime(template.startTime)}–${shortTime(template.endTime)}`;
}

export function PatternCell({
  value,
  onChange,
  disabled,
  templates,
}: {
  value: string | null;
  onChange: (shiftTemplateId: string | null) => void;
  disabled?: boolean;
  templates: ShiftTemplate[];
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = value ? templates.find((t) => t.id === value) : null;

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function handleReposition() {
      setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [open]);

  function toggleOpen() {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setCoords({ top: rect.bottom, left: rect.left, width: rect.width });
    }
    setOpen((v) => !v);
  }

  function pick(shiftTemplateId: string | null) {
    onChange(shiftTemplateId);
    setOpen(false);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={toggleOpen}
        style={
          selected
            ? { backgroundColor: `${selected.color}26`, color: selected.color, borderColor: `${selected.color}55` }
            : undefined
        }
        className={`w-full rounded border px-2 py-1 text-left text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60 ${
          selected ? "" : "border-stone-200 bg-white text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400"
        }`}
      >
        {selected ? shiftLabel(selected) : "Folga"}
      </button>
      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: coords.top, left: coords.left, minWidth: coords.width }}
            className="fixed z-50 mt-1 w-max rounded-md border border-stone-200 bg-white py-1 text-xs shadow-lg dark:border-stone-700 dark:bg-stone-900"
          >
            <button
              type="button"
              onClick={() => pick(null)}
              className="block w-full px-3 py-1.5 text-left font-medium text-stone-500 hover:bg-stone-50 dark:text-stone-400 dark:hover:bg-stone-800"
            >
              Folga
            </button>
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => pick(t.id)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-medium hover:bg-stone-50 dark:hover:bg-stone-800"
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                {shiftLabel(t)}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
