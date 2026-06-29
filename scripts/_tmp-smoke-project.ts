import "dotenv/config";
import { prisma } from "../src/lib/prisma";

async function main() {
  const project = await prisma.project.findUnique({
    where: { id: "cmqy50uxd0003vn4csgmr1rpn" },
    include: {
      tasks: {
        orderBy: { priority: "desc" },
        select: {
          id: true,
          title: true,
          lifecycle: true,
          description: true,
          acceptanceCriteria: true,
          priority: true,
          ownerAgent: { select: { id: true, role: true, displayName: true } },
        },
      },
      agents: { select: { id: true, role: true, displayName: true } },
    },
  });
  console.log(JSON.stringify(project, null, 2));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
