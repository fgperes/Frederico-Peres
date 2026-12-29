"use client";

import { useState } from "react";
import type { Department, Location, Team, Employee } from "@prisma/client";
import { Button, Card, Badge } from "@/components/ui";
import { EmployeeForm } from "../employee-form";
import type { EmployeeFormState } from "../actions";
import {
  ID_DOCUMENT_TYPE_LABELS,
  EDUCATION_LEVEL_LABELS,
  type IdDocumentType,
  type EducationLevel,
} from "@/lib/employee-constants";

// O design mostra a Ficha como um resumo só de leitura (3 cartões +
// Emergências) com um botão "Editar dados" — só ao clicar é que aparece o
// formulário completo, em vez do formulário estar sempre aberto.
export function FichaBody({
  employee,
  canEdit,
  departments,
  teams,
  locations,
  managers,
  jobTitles,
  action,
}: {
  employee: Employee;
  canEdit: boolean;
  departments: Department[];
  teams: Team[];
  locations: Location[];
  managers: Employee[];
  jobTitles: string[];
  action: (prevState: EmployeeFormState, formData: FormData) => Promise<EmployeeFormState>;
}) {
  const [editing, setEditing] = useState(false);

  if (!canEdit) {
    return (
      <Card>
        <ReadOnlySummary employee={employee} />
      </Card>
    );
  }

  if (editing) {
    return (
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Editar dados</h2>
          <Button variant="secondary" type="button" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
        </div>
        <EmployeeForm action={action} departments={departments} teams={teams} locations={locations} managers={managers} jobTitles={jobTitles} employee={employee} />
      </Card>
    );
  }

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Dados</h2>
        <Button type="button" onClick={() => setEditing(true)}>
          Editar dados
        </Button>
      </div>
      <ReadOnlySummary employee={employee} />
    </Card>
  );
}

function ReadOnlySummary({ employee }: { employee: Employee }) {
  const isExpired =
    !employee.idDocumentNoExpiry &&
    !!employee.idDocumentExpiry &&
    employee.idDocumentExpiry < new Date();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
            Dados profissionais
          </h3>
          <dl className="space-y-3 text-sm">
            <Info label="Número de Colaborador" value={employee.employeeNumber ?? "—"} />
            <Info label="Função" value={employee.jobTitle} />
            <Info
              label="Tipo de vínculo"
              value={employee.employmentType === "FULL_TIME" ? "Full-time" : "Part-time"}
            />
            <Info label="Horas semanais" value={String(employee.weeklyHours)} />
            <Info
              label="Data de admissão"
              value={employee.hireDate ? employee.hireDate.toLocaleDateString("pt-PT") : "—"}
            />
            <Info label="Email" value={employee.email} />
          </dl>
        </section>

        <section>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
            Identificação
          </h3>
          <dl className="space-y-3 text-sm">
            <Info
              label="Documento de identificação"
              value={
                employee.idDocumentType
                  ? ID_DOCUMENT_TYPE_LABELS[employee.idDocumentType as IdDocumentType]
                  : "—"
              }
            />
            <div>
              <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">Validade</dt>
              <dd className="mt-0.5 flex items-center gap-2 text-stone-900 dark:text-stone-100">
                {employee.idDocumentNoExpiry
                  ? "Vitalício"
                  : employee.idDocumentExpiry
                    ? employee.idDocumentExpiry.toLocaleDateString("pt-PT")
                    : "—"}
                {isExpired && <Badge color="red">Caducado</Badge>}
              </dd>
            </div>
            <Info label="Local de emissão" value={employee.idDocumentIssuePlace ?? "—"} />
            <Info label="Nacionalidade" value={employee.nationality ?? "—"} />
            <Info
              label="Habilitações literárias"
              value={
                employee.educationLevel
                  ? EDUCATION_LEVEL_LABELS[employee.educationLevel as EducationLevel]
                  : "—"
              }
            />
            <Info label="Número de filhos" value={String(employee.childrenCount ?? 0)} />
          </dl>
        </section>

        <section>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
            Contactos
          </h3>
          <dl className="space-y-3 text-sm">
            <Info label="Telemóvel" value={employee.mobilePhone ?? "—"} />
            <Info label="Telefone" value={employee.phone ?? "—"} />
            <Info label="Morada" value={employee.address ?? "—"} />
            <Info label="Localidade" value={employee.locality ?? "—"} />
            <Info label="Código-postal" value={employee.postalCode ?? "—"} />
            <Info label="País" value={employee.country ?? "—"} />
          </dl>
        </section>
      </div>

      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
          Emergências
        </h3>
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <Info label="Tipo de sangue" value={employee.bloodType ?? "—"} />
          <Info
            label="Contacto 1"
            value={[employee.emergencyContact1Name, employee.emergencyContact1Phone].filter(Boolean).join(" · ") || "—"}
          />
          <Info
            label="Contacto 2"
            value={[employee.emergencyContact2Name, employee.emergencyContact2Phone].filter(Boolean).join(" · ") || "—"}
          />
        </dl>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">{label}</dt>
      <dd className="mt-0.5 text-stone-900 dark:text-stone-100">{value}</dd>
    </div>
  );
}
