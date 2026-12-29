import { prisma } from "@/lib/prisma";
import { computePayslipBreakdown, toPayslipRecord } from "@/lib/payroll";

async function main() {
  const employees = await prisma.employee.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
  let created = 0, failed = 0;
  const year = 2026;
  for (const month of [7, 8, 9]) {
    for (const emp of employees) {
      try {
        const breakdown = await computePayslipBreakdown(emp.id, year, month);
        const record = toPayslipRecord(breakdown);
        await prisma.payslip.upsert({
          where: { employeeId_year_month: { employeeId: emp.id, year, month } },
          create: { ...record },
          update: { ...record, regeneratedAt: new Date() },
        });
        created++;
      } catch (e) {
        failed++;
      }
    }
    console.log(`mes ${month}: ok`);
  }
  console.log({ created, failed });
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
