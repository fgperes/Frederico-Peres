import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.workMedicineAppointment.count();
  if (existing > 0) {
    console.log("Já existem agendamentos — a saltar seed.");
    return;
  }

  const entityDefs = [
    { name: "Clínica do Trabalho", nif: "500200100", address: "Av. da Liberdade 120, Lisboa" },
    { name: "SaúdeLab", nif: "500200101", address: "Rua do Porto 45, Porto" },
  ];
  const entities: { id: string; addressId: string }[] = [];
  for (const e of entityDefs) {
    const entity = await prisma.workMedicineEntity.upsert({
      where: { nif: e.nif },
      update: {},
      create: { name: e.name, nif: e.nif },
    });
    const address =
      (await prisma.workMedicineAddress.findFirst({ where: { entityId: entity.id } })) ??
      (await prisma.workMedicineAddress.create({ data: { entityId: entity.id, address: e.address } }));
    entities.push({ id: entity.id, addressId: address.id });
  }

  const employees = await prisma.employee.findMany({
    where: { status: "ACTIVE" },
    select: { id: true },
    orderBy: { firstName: "asc" },
    take: 130,
  });
  if (employees.length < 10) throw new Error("Not enough employees to seed");

  const admin = await prisma.user.findUnique({ where: { email: "fred.gp92@gmail.com" } });
  if (!admin) throw new Error("Admin user not found");

  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const rows: {
    employeeId: string;
    entityId: string;
    addressId: string;
    scheduledAt: Date;
    status: string;
    resultStatus?: string;
    resultNotes?: string;
  }[] = [];

  // Exames nos próximos 30 dias (AGENDADA)
  for (let i = 0; i < 9; i++) {
    rows.push({
      employeeId: employees[i].id,
      entityId: entities[i % 2].id,
      addressId: entities[i % 2].addressId,
      scheduledAt: new Date(now.getTime() + (i + 1) * 3 * dayMs),
      status: "AGENDADA",
    });
  }

  // Por agendar (A_CONFIRMAR_REALIZACAO)
  for (let i = 9; i < 13; i++) {
    rows.push({
      employeeId: employees[i].id,
      entityId: entities[i % 2].id,
      addressId: entities[i % 2].addressId,
      scheduledAt: new Date(now.getTime() - 2 * dayMs),
      status: "A_CONFIRMAR_REALIZACAO",
    });
  }

  // Fichas em atraso (passado, não fechada)
  for (let i = 13; i < 15; i++) {
    rows.push({
      employeeId: employees[i].id,
      entityId: entities[i % 2].id,
      addressId: entities[i % 2].addressId,
      scheduledAt: new Date(now.getTime() - 10 * dayMs),
      status: "PENDENTE_RESULTADO",
    });
  }

  // Aptos (fechadas, resultado APTO)
  for (let i = 15; i < 121; i++) {
    rows.push({
      employeeId: employees[i % employees.length].id,
      entityId: entities[i % 2].id,
      addressId: entities[i % 2].addressId,
      scheduledAt: new Date(now.getTime() - (30 + i) * dayMs),
      status: "FECHADA",
      resultStatus: "APTO",
      resultNotes: "Sem restrições.",
    });
  }

  // Alguns não aptos
  for (let i = 0; i < 4; i++) {
    rows.push({
      employeeId: employees[(121 + i) % employees.length].id,
      entityId: entities[i % 2].id,
      addressId: entities[i % 2].addressId,
      scheduledAt: new Date(now.getTime() - (40 + i) * dayMs),
      status: "FECHADA",
      resultStatus: "NAO_APTO",
      resultNotes: "Apto condicionalmente — reavaliar em 3 meses.",
    });
  }

  for (const r of rows) {
    await prisma.workMedicineAppointment.create({
      data: {
        employee: { connect: { id: r.employeeId } },
        entity: { connect: { id: r.entityId } },
        address: { connect: { id: r.addressId } },
        scheduledAt: r.scheduledAt,
        status: r.status,
        resultStatus: r.resultStatus,
        resultNotes: r.resultNotes,
        createdBy: { connect: { id: admin.id } },
      },
    });
  }

  console.log(`Criados ${rows.length} agendamentos de medicina do trabalho.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
