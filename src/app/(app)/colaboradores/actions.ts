"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { canWrite, canManageEmployeeAccess, type Role } from "@/lib/roles";
import { logAudit } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { parseExcelFile } from "@/lib/excel";
import { ID_DOCUMENT_TYPES, EDUCATION_LEVELS, BLOOD_TYPES } from "@/lib/employee-constants";
import { notifyNewEmployeeWorkMedicine } from "@/lib/work-medicine";

const employeeSchema = z.object({
  employeeNumber: z
    .string()
    .optional()
    .refine((v) => !v || /^\d+$/.test(v), "Número de colaborador deve conter apenas dígitos"),
  firstName: z.string().min(1, "Nome próprio obrigatório"),
  lastName: z.string().min(1, "Apelido obrigatório"),
  email: z.string().email("Email inválido"),
  phone: z.string().optional(),
  nif: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{9}$/.test(v), "NIF deve ter 9 dígitos"),
  iban: z
    .string()
    .optional()
    .refine(
      (v) => !v || /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v.replace(/\s/g, "")),
      "IBAN inválido"
    ),
  address: z.string().optional(),
  idDocument: z.string().optional(),
  idDocumentType: z.enum(ID_DOCUMENT_TYPES).optional().or(z.literal("")),
  idDocumentExpiry: z.string().optional(),
  idDocumentNoExpiry: z.coerce.boolean().optional(),
  socialSecurityNo: z.string().optional(),
  birthDate: z.string().optional(),
  idDocumentIssuePlace: z.string().optional(),
  nationality: z.string().optional(),
  educationLevel: z.enum(EDUCATION_LEVELS).optional().or(z.literal("")),
  erpCode: z.string().optional(),
  mealCardIban: z.string().optional(),
  expensesIban: z.string().optional(),
  childrenCount: z.coerce.number().int().min(0).optional(),
  country: z.string().optional(),
  locality: z.string().optional(),
  postalCode: z.string().optional(),
  mobilePhone: z.string().optional(),
  bloodType: z.enum(BLOOD_TYPES).optional().or(z.literal("")),
  emergencyContact1Name: z.string().optional(),
  emergencyContact1Phone: z.string().optional(),
  emergencyContact2Name: z.string().optional(),
  emergencyContact2Phone: z.string().optional(),
  maritalStatus: z.enum(["NAO_CASADO", "CASADO_UNICO_TITULAR", "CASADO_DOIS_TITULARES"]).optional().or(z.literal("")),
  dependents: z.coerce.number().int().min(0).optional(),
  fiscalRegion: z.enum(["CONTINENTE", "ACORES", "MADEIRA"]).optional(),
  jobTitle: z.string().min(1, "Função obrigatória"),
  departmentId: z.string().optional(),
  teamId: z.string().optional(),
  locationId: z.string().optional(),
  managerId: z.string().optional(),
  // Só usados na criação (sem contrato ainda) — na edição, estes dados
  // passam a vir do contrato ativo e o formulário deixa de os enviar.
  employmentType: z.enum(["FULL_TIME", "PART_TIME"]).optional(),
  weeklyHours: z.coerce.number().min(0).max(80).optional(),
  restrictions: z.string().optional(),
  shiftPreferences: z.string().optional(),
  skills: z.string().optional(),
  hireDate: z.string().optional(),
  createUser: z.coerce.boolean().optional(),
  userPassword: z.string().optional(),
});

async function assertCanWrite() {
  const user = await requireUser();
  if (!canWrite(user.roles, "recursos")) {
    throw new Error("Sem permissão para editar colaboradores.");
  }
  return user;
}

function toNullable(v?: string) {
  return v && v.length > 0 ? v : null;
}

// Cria a conta de utilizador ligada a um colaborador — usado quando a
// opção "Criar também utilizador de acesso" é marcada na ficha (na
// criação, ou na edição se ainda não tiver conta). Perfil por omissão:
// Colaborador — pode ser ajustado depois em Perfis e Acessos.
async function maybeCreateLinkedUser(params: {
  employeeId: string;
  email: string;
  firstName: string;
  lastName: string;
  alreadyHasUser: boolean;
  createUser?: boolean;
  userPassword?: string;
  actorId: string;
  actorRoles: Role[];
}) {
  if (!params.createUser || params.alreadyHasUser) return;
  if (!canManageEmployeeAccess(params.actorRoles)) {
    throw new Error("Sem permissão para criar utilizadores de acesso.");
  }
  if (!params.userPassword || params.userPassword.length < 10) {
    throw new Error("A password do utilizador deve ter pelo menos 10 caracteres.");
  }

  const existingUser = await prisma.user.findUnique({ where: { email: params.email } });
  if (existingUser) {
    throw new Error("Já existe um utilizador com este email — não é possível criar outro.");
  }

  const passwordHash = await bcrypt.hash(params.userPassword, 12);
  const newUser = await prisma.user.create({
    data: {
      name: `${params.firstName} ${params.lastName}`,
      email: params.email,
      passwordHash,
      mustChangePassword: true,
      roles: { create: [{ role: "COLABORADOR" }] },
    },
  });
  await prisma.employee.update({
    where: { id: params.employeeId },
    data: { userId: newUser.id },
  });

  await logAudit({
    userId: params.actorId,
    action: "CREATE",
    entity: "User",
    entityId: newUser.id,
    details: `Criado ${params.email} (conta de colaborador) com perfil: Colaborador`,
  });
}

export type EmployeeFormState = { error?: string };

export async function createEmployee(
  _prev: EmployeeFormState,
  formData: FormData
): Promise<EmployeeFormState> {
  let employeeId: string;
  try {
    const user = await assertCanWrite();

    const raw = Object.fromEntries(formData.entries());
    const parsed = employeeSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(parsed.error.issues.map((i) => i.message).join("; "));
    }
    const data = parsed.data;

    if (data.employeeNumber) {
      const exists = await prisma.employee.findUnique({ where: { employeeNumber: data.employeeNumber } });
      if (exists) throw new Error(`Já existe um colaborador com o número ${data.employeeNumber}.`);
    }

    const contractDocumentName = String(formData.get("contractDocumentName") ?? "").trim();
    const contractDocumentData = String(formData.get("contractDocumentData") ?? "").trim();
    if (!contractDocumentData) {
      throw new Error("O contrato de trabalho é obrigatório.");
    }
    if (contractDocumentData.length > 3_000_000) {
      throw new Error("Contrato de trabalho demasiado grande (máximo aprox. 2MB).");
    }
    const contractMimeMatch = contractDocumentData.match(/^data:([^;]+);base64,/);
    const contractMimeType = contractMimeMatch?.[1] ?? "application/octet-stream";

    const employee = await prisma.employee.create({
      data: {
        employeeNumber: toNullable(data.employeeNumber),
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email.toLowerCase().trim(),
        phone: toNullable(data.phone),
        nif: toNullable(data.nif),
        iban: toNullable(data.iban),
        address: toNullable(data.address),
        idDocument: toNullable(data.idDocument),
        idDocumentType: toNullable(data.idDocumentType),
        idDocumentExpiry: data.idDocumentNoExpiry
          ? null
          : data.idDocumentExpiry
            ? new Date(data.idDocumentExpiry)
            : null,
        idDocumentNoExpiry: !!data.idDocumentNoExpiry,
        socialSecurityNo: toNullable(data.socialSecurityNo),
        birthDate: data.birthDate ? new Date(data.birthDate) : null,
        idDocumentIssuePlace: toNullable(data.idDocumentIssuePlace),
        nationality: toNullable(data.nationality),
        educationLevel: toNullable(data.educationLevel),
        erpCode: toNullable(data.erpCode),
        mealCardIban: toNullable(data.mealCardIban),
        expensesIban: toNullable(data.expensesIban),
        childrenCount: data.childrenCount ?? 0,
        country: toNullable(data.country),
        locality: toNullable(data.locality),
        postalCode: toNullable(data.postalCode),
        mobilePhone: toNullable(data.mobilePhone),
        bloodType: toNullable(data.bloodType),
        emergencyContact1Name: toNullable(data.emergencyContact1Name),
        emergencyContact1Phone: toNullable(data.emergencyContact1Phone),
        emergencyContact2Name: toNullable(data.emergencyContact2Name),
        emergencyContact2Phone: toNullable(data.emergencyContact2Phone),
        maritalStatus: toNullable(data.maritalStatus),
        dependents: data.dependents ?? 0,
        fiscalRegion: data.fiscalRegion ?? "CONTINENTE",
        jobTitle: data.jobTitle,
        departmentId: toNullable(data.departmentId),
        teamId: toNullable(data.teamId),
        locationId: toNullable(data.locationId),
        managerId: toNullable(data.managerId),
        employmentType: data.employmentType ?? "FULL_TIME",
        weeklyHours: data.weeklyHours ?? 40,
        restrictions: toNullable(data.restrictions),
        shiftPreferences: toNullable(data.shiftPreferences),
        skills: toNullable(data.skills),
        hireDate: data.hireDate ? new Date(data.hireDate) : null,
        status: "ACTIVE",
      },
    });

    await prisma.employeeDocument.create({
      data: {
        employeeId: employee.id,
        name: "Contrato de trabalho",
        type: contractMimeType,
        fileName: contractDocumentName || "contrato_de_trabalho",
        fileData: contractDocumentData,
        uploadedById: user.id,
      },
    });

    await logAudit({
      userId: user.id,
      action: "CREATE",
      entity: "Employee",
      entityId: employee.id,
      details: `${employee.firstName} ${employee.lastName}`,
    });

    await notifyNewEmployeeWorkMedicine(employee.id, `${employee.firstName} ${employee.lastName}`);

    await maybeCreateLinkedUser({
      employeeId: employee.id,
      email: employee.email,
      firstName: employee.firstName,
      lastName: employee.lastName,
      alreadyHasUser: false,
      createUser: data.createUser,
      userPassword: data.userPassword,
      actorId: user.id,
      actorRoles: user.roles,
    });

    employeeId = employee.id;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao criar colaborador." };
  }

  revalidatePath("/colaboradores");
  redirect(`/colaboradores/${employeeId}`);
}

export async function updateEmployee(
  employeeId: string,
  _prev: EmployeeFormState,
  formData: FormData
): Promise<EmployeeFormState> {
  try {
    const user = await assertCanWrite();

    const raw = Object.fromEntries(formData.entries());
    const parsed = employeeSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(parsed.error.issues.map((i) => i.message).join("; "));
    }
    const data = parsed.data;

    const before = await prisma.employee.findUniqueOrThrow({
      where: { id: employeeId },
    });

    if (data.employeeNumber && data.employeeNumber !== before.employeeNumber) {
      const exists = await prisma.employee.findUnique({ where: { employeeNumber: data.employeeNumber } });
      if (exists) throw new Error(`Já existe um colaborador com o número ${data.employeeNumber}.`);
    }

    const employee = await prisma.employee.update({
      where: { id: employeeId },
      data: {
        employeeNumber: toNullable(data.employeeNumber),
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email.toLowerCase().trim(),
        phone: toNullable(data.phone),
        nif: toNullable(data.nif),
        iban: toNullable(data.iban),
        address: toNullable(data.address),
        idDocument: toNullable(data.idDocument),
        idDocumentType: toNullable(data.idDocumentType),
        idDocumentExpiry: data.idDocumentNoExpiry
          ? null
          : data.idDocumentExpiry
            ? new Date(data.idDocumentExpiry)
            : null,
        idDocumentNoExpiry: !!data.idDocumentNoExpiry,
        socialSecurityNo: toNullable(data.socialSecurityNo),
        birthDate: data.birthDate ? new Date(data.birthDate) : null,
        idDocumentIssuePlace: toNullable(data.idDocumentIssuePlace),
        nationality: toNullable(data.nationality),
        educationLevel: toNullable(data.educationLevel),
        erpCode: toNullable(data.erpCode),
        mealCardIban: toNullable(data.mealCardIban),
        expensesIban: toNullable(data.expensesIban),
        childrenCount: data.childrenCount ?? 0,
        country: toNullable(data.country),
        locality: toNullable(data.locality),
        postalCode: toNullable(data.postalCode),
        mobilePhone: toNullable(data.mobilePhone),
        bloodType: toNullable(data.bloodType),
        emergencyContact1Name: toNullable(data.emergencyContact1Name),
        emergencyContact1Phone: toNullable(data.emergencyContact1Phone),
        emergencyContact2Name: toNullable(data.emergencyContact2Name),
        emergencyContact2Phone: toNullable(data.emergencyContact2Phone),
        maritalStatus: toNullable(data.maritalStatus),
        dependents: data.dependents ?? 0,
        fiscalRegion: data.fiscalRegion ?? "CONTINENTE",
        jobTitle: data.jobTitle,
        departmentId: toNullable(data.departmentId),
        teamId: toNullable(data.teamId),
        locationId: toNullable(data.locationId),
        managerId: toNullable(data.managerId),
        // employmentType/weeklyHours não vêm daqui — passam a ser definidos
        // exclusivamente pelo contrato ativo (ver separador Contratos).
        restrictions: toNullable(data.restrictions),
        shiftPreferences: toNullable(data.shiftPreferences),
        skills: toNullable(data.skills),
        hireDate: data.hireDate ? new Date(data.hireDate) : null,
      },
    });

    const historyEntries: { field: string; oldValue: string; newValue: string }[] = [];
    if (before.departmentId !== employee.departmentId) {
      historyEntries.push({
        field: "departmentId",
        oldValue: before.departmentId ?? "-",
        newValue: employee.departmentId ?? "-",
      });
    }
    if (before.jobTitle !== employee.jobTitle) {
      historyEntries.push({
        field: "jobTitle",
        oldValue: before.jobTitle,
        newValue: employee.jobTitle,
      });
    }
    if (historyEntries.length > 0) {
      await prisma.employeeHistory.createMany({
        data: historyEntries.map((h) => ({
          employeeId: employee.id,
          field: h.field,
          oldValue: h.oldValue,
          newValue: h.newValue,
          changedBy: user.name,
        })),
      });
    }

    await logAudit({
      userId: user.id,
      action: "UPDATE",
      entity: "Employee",
      entityId: employee.id,
      details: `${employee.firstName} ${employee.lastName}`,
    });

    await maybeCreateLinkedUser({
      employeeId: employee.id,
      email: employee.email,
      firstName: employee.firstName,
      lastName: employee.lastName,
      alreadyHasUser: !!before.userId,
      createUser: data.createUser,
      userPassword: data.userPassword,
      actorId: user.id,
      actorRoles: user.roles,
    });

    revalidatePath("/colaboradores");
    revalidatePath(`/colaboradores/${employee.id}`);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao atualizar colaborador." };
  }

  redirect("/colaboradores?saved=1");
}

export async function setEmployeeStatus(employeeId: string, status: "ACTIVE" | "INACTIVE") {
  const user = await assertCanWrite();

  const employee = await prisma.employee.update({
    where: { id: employeeId },
    data: { status },
  });

  await logAudit({
    userId: user.id,
    action: status === "ACTIVE" ? "ACTIVATE" : "DEACTIVATE",
    entity: "Employee",
    entityId: employee.id,
    details: `${employee.firstName} ${employee.lastName}`,
  });

  // Ativar/inativar o colaborador reflete-se na conta de acesso ligada.
  if (employee.userId) {
    const active = status === "ACTIVE";
    await prisma.user.update({ where: { id: employee.userId }, data: { active } });
    await logAudit({
      userId: user.id,
      action: active ? "ACTIVATE" : "DEACTIVATE",
      entity: "User",
      entityId: employee.userId,
      details: `Sincronizado a partir do colaborador ${employee.firstName} ${employee.lastName}`,
    });
    revalidatePath("/acessos");
  }

  revalidatePath("/colaboradores");
  revalidatePath(`/colaboradores/${employee.id}`);
}

export type ImportState = {
  error?: string;
  result?: { total: number; created: number; errorReport: string[] };
};

// Dados pessoais obrigatórios do colaborador (não é possível importar uma
// linha sem estes campos): nome próprio, apelido, email e NIF. A função
// (jobTitle) também é exigida, mas por ser um dado organizacional
// obrigatório na base de dados — não é "dado pessoal".
const importRowSchema = z.object({
  firstName: z.coerce.string().trim().min(1, "nome próprio em falta (dado pessoal obrigatório)"),
  lastName: z.coerce.string().trim().min(1, "apelido em falta (dado pessoal obrigatório)"),
  email: z
    .coerce.string()
    .trim()
    .min(1, "email em falta (dado pessoal obrigatório)")
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "email inválido"),
  nif: z
    .coerce.string()
    .trim()
    .min(1, "NIF em falta (dado pessoal obrigatório)")
    .regex(/^\d{9}$/, "NIF deve ter 9 dígitos"),
  jobTitle: z.coerce.string().trim().min(1, "função em falta"),
  department: z.string().optional(),
  employmentType: z.enum(["FULL_TIME", "PART_TIME"]).default("FULL_TIME"),
  weeklyHours: z.coerce.number().min(0).max(80).default(40),
  phone: z.string().optional(),
  hireDate: z.string().optional(),
});

// GR-04 / CD-01 / CD-03: importação em massa de colaboradores via Excel,
// com validação linha a linha e registo em histórico de importações.
export async function importEmployeesAction(
  _prev: ImportState,
  formData: FormData
): Promise<ImportState> {
  const user = await assertCanWrite();

  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) return { error: "Selecione um ficheiro Excel." };

  let rows: Record<string, unknown>[];
  try {
    rows = await parseExcelFile(file);
  } catch {
    return { error: "Não foi possível ler o ficheiro. Confirme que é um Excel válido (.xlsx)." };
  }

  if (rows.length === 0) return { error: "O ficheiro não contém linhas de dados." };

  const departments = await prisma.department.findMany();
  const deptByName = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));

  const importLog = await prisma.importLog.create({
    data: {
      userId: user.id,
      type: "EMPLOYEES",
      fileName: file.name,
      status: "PARTIAL",
      totalRows: rows.length,
    },
  });

  const errorReport: string[] = [];
  let created = 0;

  for (let i = 0; i < rows.length; i++) {
    const rowNum = i + 2; // linha 1 é o cabeçalho
    const parsed = importRowSchema.safeParse(rows[i]);
    if (!parsed.success) {
      errorReport.push(`Linha ${rowNum}: ${parsed.error.issues.map((iss) => iss.message).join("; ")}`);
      continue;
    }
    const data = parsed.data;

    const exists = await prisma.employee.findUnique({ where: { email: data.email.toLowerCase() } });
    if (exists) {
      errorReport.push(`Linha ${rowNum}: já existe um colaborador com o email ${data.email}.`);
      continue;
    }

    const nifExists = await prisma.employee.findUnique({ where: { nif: data.nif } });
    if (nifExists) {
      errorReport.push(`Linha ${rowNum}: já existe um colaborador com o NIF ${data.nif}.`);
      continue;
    }

    const departmentId = data.department ? deptByName.get(data.department.toLowerCase()) : undefined;

    try {
      const imported = await prisma.employee.create({
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email.toLowerCase(),
          jobTitle: data.jobTitle,
          departmentId: departmentId ?? null,
          employmentType: data.employmentType,
          weeklyHours: data.weeklyHours,
          nif: data.nif || null,
          phone: data.phone || null,
          hireDate: data.hireDate ? new Date(data.hireDate) : null,
          status: "ACTIVE",
          importLogId: importLog.id,
        },
      });
      await notifyNewEmployeeWorkMedicine(imported.id, `${imported.firstName} ${imported.lastName}`);
      created++;
    } catch (e) {
      errorReport.push(`Linha ${rowNum}: erro ao criar registo (${e instanceof Error ? e.message : "desconhecido"}).`);
    }
  }

  await prisma.importLog.update({
    where: { id: importLog.id },
    data: {
      status: errorReport.length === 0 ? "SUCCESS" : created === 0 ? "ERROR" : "PARTIAL",
      errorRows: errorReport.length,
      errorReport: errorReport.length > 0 ? errorReport.join("\n") : null,
    },
  });

  await logAudit({
    userId: user.id,
    action: "IMPORT",
    entity: "Employee",
    entityId: importLog.id,
    details: `${created}/${rows.length} colaboradores importados de ${file.name}`,
  });

  revalidatePath("/colaboradores");
  revalidatePath("/colaboradores/importar");

  return { result: { total: rows.length, created, errorReport } };
}

export async function revertEmployeeImport(importLogId: string) {
  const user = await assertCanWrite();

  const result = await prisma.employee.deleteMany({ where: { importLogId } });
  await prisma.importLog.update({
    where: { id: importLogId },
    data: { status: "REVERTED" },
  });

  await logAudit({
    userId: user.id,
    action: "REVERT_IMPORT",
    entity: "Employee",
    entityId: importLogId,
    details: `${result.count} colaboradores removidos`,
  });

  revalidatePath("/colaboradores");
  revalidatePath("/colaboradores/importar");
}

// Seleção em massa na lista de Colaboradores — ativa/inativa vários de
// uma vez (reaproveita a mesma lógica de setEmployeeStatus, incluindo a
// sincronização com a conta de acesso ligada, para cada colaborador).
export async function bulkSetEmployeeStatusAction(employeeIds: string[], status: "ACTIVE" | "INACTIVE") {
  for (const id of employeeIds) {
    await setEmployeeStatus(id, status);
  }
  return { updated: employeeIds.length };
}

// Seleção em massa na lista de Colaboradores — muda o departamento de
// vários colaboradores de uma só vez.
export async function bulkSetDepartmentAction(employeeIds: string[], departmentId: string | null) {
  const user = await assertCanWrite();

  const result = await prisma.employee.updateMany({
    where: { id: { in: employeeIds } },
    data: { departmentId },
  });

  await logAudit({
    userId: user.id,
    action: "UPDATE",
    entity: "Employee",
    entityId: employeeIds.join(","),
    details: `Departamento alterado em massa para ${result.count} colaborador(es)`,
  });

  revalidatePath("/colaboradores");
  return { updated: result.count };
}
