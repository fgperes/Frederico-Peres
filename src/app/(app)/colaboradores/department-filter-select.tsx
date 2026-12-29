"use client";

export function DepartmentFilterSelect({
  departments,
  defaultValue,
}: {
  departments: { id: string; name: string }[];
  defaultValue: string;
}) {
  return (
    <select
      name="departmentId"
      defaultValue={defaultValue}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
    >
      <option value="">+ Filtro: Departamento</option>
      {departments.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </select>
  );
}
