"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, UserX, UserCheck, FolderInput } from "lucide-react";
import { Badge, Button, EmptyState } from "@/components/ui";
import { AvatarImage } from "@/lib/avatars";
import { bulkSetEmployeeStatusAction, bulkSetDepartmentAction } from "./actions";

type EmployeeRow = {
  id: string;
  employeeNumber: string | null;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  employmentType: string;
  status: string;
  userId: string | null;
  department: { name: string } | null;
  team: { name: string } | null;
  location: { name: string } | null;
  user: { avatarKey: string | null; avatarImage: string | null } | null;
};

export function EmployeesTable({
  employees,
  departments,
  canEdit,
}: {
  employees: EmployeeRow[];
  departments: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const [departmentTarget, setDepartmentTarget] = useState("");
  const router = useRouter();

  const allSelected = employees.length > 0 && selected.size === employees.length;

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(employees.map((e) => e.id)));
  }

  function toggleOne(id: string) {
    setSelected((curr) => {
      const next = new Set(curr);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selectedRows = useMemo(() => employees.filter((e) => selected.has(e.id)), [employees, selected]);

  function exportSelected() {
    const headers = ["Nº", "Nome", "Email", "Função", "Departamento", "Estado"];
    const rows = selectedRows.map((e) => [
      e.employeeNumber ?? "",
      `${e.firstName} ${e.lastName}`,
      e.email,
      e.jobTitle,
      e.department?.name ?? "",
      e.status === "ACTIVE" ? "Ativo" : "Inativo",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"))
      .join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "colaboradores_selecionados.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function runBulkStatus(status: "ACTIVE" | "INACTIVE") {
    startTransition(async () => {
      await bulkSetEmployeeStatusAction([...selected], status);
      setSelected(new Set());
      router.refresh();
    });
  }

  function runBulkDepartment() {
    if (!departmentTarget) return;
    startTransition(async () => {
      await bulkSetDepartmentAction([...selected], departmentTarget);
      setSelected(new Set());
      setDepartmentTarget("");
      router.refresh();
    });
  }

  return (
    <div>
      {canEdit && selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 dark:border-violet-500/30 dark:bg-violet-500/10">
          <span className="text-sm font-medium text-violet-800 dark:text-violet-300">
            {selected.size} selecionado(s)
          </span>
          <Button variant="secondary" onClick={exportSelected} disabled={pending}>
            <Download size={14} /> Exportar
          </Button>
          <div className="flex items-center gap-1.5">
            <select
              value={departmentTarget}
              onChange={(e) => setDepartmentTarget(e.target.value)}
              className="rounded-md border border-stone-300 px-2 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
            >
              <option value="">Mudar departamento...</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <Button variant="secondary" onClick={runBulkDepartment} disabled={pending || !departmentTarget}>
              <FolderInput size={14} /> Aplicar
            </Button>
          </div>
          <Button variant="secondary" onClick={() => runBulkStatus("ACTIVE")} disabled={pending}>
            <UserCheck size={14} /> Ativar
          </Button>
          <Button variant="danger" onClick={() => runBulkStatus("INACTIVE")} disabled={pending}>
            <UserX size={14} /> Desativar
          </Button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="text-xs text-stone-500 hover:underline dark:text-stone-400"
          >
            Limpar seleção
          </button>
        </div>
      )}

      {employees.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
          <EmptyState message="Nenhum colaborador encontrado." />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50/60 text-xs uppercase tracking-wide text-stone-500 dark:border-stone-800 dark:bg-stone-900/60 dark:text-stone-400">
              <tr>
                {canEdit && (
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      aria-label="Selecionar todos"
                      className="h-4 w-4 rounded border-stone-300"
                    />
                  </th>
                )}
                <th className="px-4 py-3">Nº</th>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Função</th>
                <th className="px-4 py-3">Departamento</th>
                <th className="px-4 py-3">Local</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
              {employees.map((e) => (
                <tr
                  key={e.id}
                  className={`hover:bg-stone-50 dark:hover:bg-stone-900 ${selected.has(e.id) ? "bg-violet-50/50 dark:bg-violet-500/5" : ""}`}
                >
                  {canEdit && (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(e.id)}
                        onChange={() => toggleOne(e.id)}
                        aria-label={`Selecionar ${e.firstName} ${e.lastName}`}
                        className="h-4 w-4 rounded border-stone-300"
                      />
                    </td>
                  )}
                  <td className="px-4 py-3 text-stone-500 dark:text-stone-400">{e.employeeNumber ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <AvatarImage
                        avatarKey={e.user?.avatarKey}
                        avatarImage={e.user?.avatarImage}
                        name={`${e.firstName} ${e.lastName}`}
                        size={32}
                      />
                      <div>
                        <Link
                          href={`/colaboradores/${e.id}`}
                          className="font-medium text-violet-700 hover:underline dark:text-violet-400"
                        >
                          {e.firstName} {e.lastName}
                        </Link>
                        <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                          {e.email}
                          {!e.userId && (
                            <span title="Sem conta de acesso" className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-stone-700 dark:text-stone-300">{e.jobTitle}</td>
                  <td className="px-4 py-3 text-stone-700 dark:text-stone-300">
                    {e.department?.name ?? "—"}
                    {e.team ? ` / ${e.team.name}` : ""}
                  </td>
                  <td className="px-4 py-3">{e.location ? <Badge color="blue">{e.location.name}</Badge> : "—"}</td>
                  <td className="px-4 py-3 text-stone-700 dark:text-stone-300">
                    {e.employmentType === "FULL_TIME" ? "Full-time" : "Part-time"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={e.status === "ACTIVE" ? "green" : "slate"}>
                      {e.status === "ACTIVE" ? "Ativo" : "Inativo"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
