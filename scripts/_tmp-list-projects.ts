import "dotenv/config";
import { prisma } from "../src/lib/prisma";

async function main() {
  const projects = await prisma.project.findMany({
    select: { id: true, name: true, status: true },
    orderBy: { updatedAt: "desc" },
  });
  console.log(projects);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
