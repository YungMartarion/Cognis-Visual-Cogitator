import { prisma } from "../src/lib/prisma";

async function main() {
  const rows = await prisma.telegramInteraction.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { chatId: true, direction: true, command: true, createdAt: true },
  });
  console.log(JSON.stringify(rows, null, 2));
}

main()
  .finally(() => prisma.$disconnect());
