import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.training.count();
  if (existing > 0) {
    console.log("Já existem formações — a saltar seed.");
    return;
  }

  const admin = await prisma.user.findUnique({ where: { email: "fred.gp92@gmail.com" } });
  if (!admin) throw new Error("Admin user not found");

  const modalityDefs = [
    { code: "PRES", description: "Presencial" },
    { code: "ONLINE", description: "Online" },
    { code: "ONLINE_SINC", description: "Online síncrona" },
    { code: "ELEARNING", description: "E-learning" },
  ];
  const modalities = new Map<string, string>();
  for (const m of modalityDefs) {
    const created = await prisma.trainingModality.upsert({
      where: { code: m.code },
      update: {},
      create: m,
    });
    modalities.set(m.description, created.id);
  }

  const entityDefs = [
    { name: "Centro Formar", nif: "500100200" },
    { name: "Academia Retalho", nif: "500100201" },
    { name: "Academia Digital", nif: "500100202" },
    { name: "Cruz Saúde", nif: "500100203" },
  ];
  const entities = new Map<string, string>();
  for (const e of entityDefs) {
    const created = await prisma.trainingEntity.upsert({
      where: { nif: e.nif },
      update: {},
      create: e,
    });
    entities.set(e.name, created.id);
  }

  const employees = await prisma.employee.findMany({
    where: { status: "ACTIVE" },
    select: { id: true },
    orderBy: { firstName: "asc" },
    take: 150,
  });
  const pick = (n: number, offset: number) =>
    employees.slice(offset, offset + n).map((e) => e.id);

  const trainingDefs = [
    {
      name: "Segurança no trabalho",
      modality: "Presencial",
      entity: "Centro Formar",
      date: new Date("2026-06-10"),
      hours: 8,
      participants: 24,
      offset: 0,
    },
    {
      name: "Atendimento ao cliente",
      modality: "Online",
      entity: "Academia Retalho",
      date: new Date("2026-04-02"),
      hours: 12,
      participants: 40,
      offset: 24,
    },
    {
      name: "Empilhadores — certificação",
      modality: "Presencial",
      entity: "Centro Formar",
      date: new Date("2026-11-26"),
      hours: 16,
      participants: 8,
      offset: 64,
    },
    {
      name: "Excel avançado",
      modality: "Online síncrona",
      entity: "Academia Digital",
      date: new Date("2026-12-03"),
      hours: 10,
      participants: 6,
      offset: 72,
    },
    {
      name: "Primeiros socorros",
      modality: "Presencial",
      entity: "Cruz Saúde",
      date: new Date("2026-09-15"),
      hours: 7,
      participants: 18,
      offset: 78,
    },
    {
      name: "RGPD para equipas",
      modality: "E-learning",
      entity: "Academia Digital",
      date: new Date("2026-12-29"),
      hours: 4,
      participants: 128,
      offset: 0,
    },
  ];

  for (const t of trainingDefs) {
    const training = await prisma.training.create({
      data: {
        name: t.name,
        modalityId: modalities.get(t.modality)!,
        entityId: entities.get(t.entity)!,
        createdById: admin.id,
        sessions: {
          create: [{ date: t.date, startTime: "09:00", hours: t.hours }],
        },
      },
    });
    const employeeIds = pick(Math.min(t.participants, employees.length), t.offset);
    await prisma.trainingEnrollment.createMany({
      data: employeeIds.map((employeeId) => ({ trainingId: training.id, employeeId })),
      skipDuplicates: true,
    });
  }

  console.log(`Criadas ${trainingDefs.length} formações.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
