import "dotenv/config";
import { TaskLifecycle } from "../src/generated/prisma/client";
import { queueWave } from "../src/lib/orchestration/wave";
import { prisma } from "../src/lib/prisma";

const SMOKE_ID = "cmqy50uxd0003vn4csgmr1rpn";
const CANCELED_BLOCKERS = [
  "cmqy50vot006wvn4cozmprfn8", // Orchestration & wave plan
  "cmqy50vpe0072vn4ci1k2lr50", // Requirements & architecture
];

async function main() {
  for (const id of CANCELED_BLOCKERS) {
    const task = await prisma.task.update({
      where: { id },
      data: { lifecycle: TaskLifecycle.DONE },
      select: { id: true, title: true, lifecycle: true },
    });
    console.log("restored:", task);
  }

  const wave = await queueWave(SMOKE_ID, { correlationId: "resume-all-smoke" });
  console.log("wave:", wave);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
