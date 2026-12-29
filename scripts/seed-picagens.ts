import { prisma } from "@/lib/prisma";

async function main() {
  const employees = await prisma.employee.findMany({ where: { status: "ACTIVE" }, take: 15 });
  const existing = await prisma.timeClockEntry.count();
  if (existing > 0) {
    console.log("already has entries", existing);
    return;
  }
  const today = new Date();
  let created = 0;
  for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
    const day = new Date(today);
    day.setDate(day.getDate() - dayOffset);
    if (day.getDay() === 0) continue; // sem domingo
    for (const emp of employees) {
      const clockIn = new Date(day);
      clockIn.setHours(9, Math.random() > 0.7 ? 15 : 0, 0, 0);
      const hasDeviationIn = clockIn.getMinutes() > 10;
      const clockOut = new Date(day);
      clockOut.setHours(18, 0, 0, 0);
      await prisma.timeClockEntry.create({
        data: {
          employeeId: emp.id,
          type: "CLOCK_IN",
          timestamp: clockIn,
          terminalType: "BIOMETRIC",
          hasDeviation: hasDeviationIn,
          deviationType: hasDeviationIn ? "LATE" : null,
          justificationStatus: hasDeviationIn ? "PENDING" : null,
        },
      });
      await prisma.timeClockEntry.create({
        data: { employeeId: emp.id, type: "CLOCK_OUT", timestamp: clockOut, terminalType: "BIOMETRIC" },
      });
      created += 2;
    }
  }
  console.log("created", created, "entries");
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
