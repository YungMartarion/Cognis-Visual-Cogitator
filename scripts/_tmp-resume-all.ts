import "dotenv/config";
import { ProjectStatus } from "../src/generated/prisma/client";
import { getSystemStatus, resumeSystem } from "../src/lib/orchestration/halt";
import { prisma } from "../src/lib/prisma";

async function main() {
  const before = await getSystemStatus();
  console.log("BEFORE:", JSON.stringify(before, null, 2));

  const resumeResult = await resumeSystem();
  console.log("resumeSystem:", resumeResult);

  const paused = await prisma.project.findMany({
    where: { status: ProjectStatus.PAUSED },
    select: { id: true, name: true, status: true },
  });
  console.log("Paused projects:", paused);

  if (paused.length) {
    const updated = await prisma.project.updateMany({
      where: { status: ProjectStatus.PAUSED },
      data: { status: ProjectStatus.ACTIVE },
    });
    console.log("Resumed projects count:", updated.count);
  }

  const after = await getSystemStatus();
  console.log("AFTER:", JSON.stringify(after, null, 2));

  const projects = await prisma.project.findMany({
    select: { id: true, name: true, status: true },
    orderBy: { updatedAt: "desc" },
  });
  console.log("All projects:", projects);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
