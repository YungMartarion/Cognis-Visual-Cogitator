import "dotenv/config";
import { prisma } from "../src/lib/prisma";

const PROJECT_ID = "cmqy50uxd0003vn4csgmr1rpn";

async function main() {
  const tasks = await prisma.task.findMany({
    where: { projectId: PROJECT_ID },
    select: {
      id: true,
      title: true,
      lifecycle: true,
      ownerAgent: { select: { id: true, role: true, displayName: true } },
    },
    orderBy: { priority: "desc" },
  });
  console.log(JSON.stringify(tasks, null, 2));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
