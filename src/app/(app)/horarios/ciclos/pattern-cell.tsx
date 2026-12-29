"use client";

import type { ShiftTemplate } from "@prisma/client";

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
  const selected = value ? templates.find((t) => t.id === value) : null;
  return (
    <select
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(e.currentTarget.value || null)}
      style={selected ? { backgroundColor: `${selected.color}26`, color: selected.color, borderColor: `${selected.color}55` } : undefined}
      className={`w-full rounded border px-1 py-1 text-xs font-medium disabled:opacity-60 ${
        selected ? "" : "border-stone-200 bg-white text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400"
      }`}
    >
      <option value="">Folga</option>
      {templates.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  );
}
