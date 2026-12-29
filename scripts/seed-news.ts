import { prisma } from "@/lib/prisma";

async function main() {
  const admin = await prisma.user.findUnique({ where: { email: "fred.gp92@gmail.com" } });
  if (!admin) throw new Error("admin not found");
  const existing = await prisma.news.count();
  if (existing > 0) {
    console.log("news already exists, skipping", existing);
    return;
  }
  await prisma.news.create({
    data: {
      subject: "Encerramento no dia 8 de dezembro",
      bodyHtml: "<p>As lojas e o escritório estarão encerrados no feriado. As escalas já refletem a alteração.</p>",
      authorId: admin.id,
      targetRoles: [],
    },
  });
  console.log("news created");
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
