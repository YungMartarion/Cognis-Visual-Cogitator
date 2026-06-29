import "dotenv/config";
import { queueWave } from "../src/lib/orchestration/wave";
import { prisma } from "../src/lib/prisma";

const SMOKE_ID = "cmqy50uxd0003vn4csgmr1rpn";

async function main() {
  const result = await queueWave(SMOKE_ID, { correlationId: "resume-all-smoke" });
  console.log("wave:", result);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
