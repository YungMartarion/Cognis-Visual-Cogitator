import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { isSystemHalted } from "../src/lib/orchestration/halt";
import { approveDiscoveryGate } from "../src/lib/projects/discovery";

async function main() {
  const projects = await prisma.project.findMany({
    select: { id: true, name: true, status: true },
    orderBy: { updatedAt: "desc" },
    take: 5,
  });
  console.log("projects:", projects);
  console.log("halted:", await isSystemHalted());

  const projectId = projects[0]?.id;
  if (!projectId) return;

  await prisma.memoryEntry.deleteMany({
    where: { projectId, key: { in: ["gate:g1", "gate:g2"] } },
  });

  const g1 = await approveDiscoveryGate(projectId, "g1", {
    source: "debug",
    skipReadinessCheck: true,
    queueWaveAfter: false,
  });
  console.log("g1:", g1);

  try {
    const g2 = await approveDiscoveryGate(projectId, "g2", {
      source: "telegram",
      skipReadinessCheck: true,
      queueWaveAfter: true,
    });
    console.log("g2:", g2);
  } catch (err) {
    console.error("g2 threw:", err);
  }
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
