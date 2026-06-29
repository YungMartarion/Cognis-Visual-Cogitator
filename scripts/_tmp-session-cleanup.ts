import "dotenv/config";
import { TaskLifecycle } from "@/generated/prisma/client";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { getOrchestrationQueue } from "@/lib/orchestration/queue";
import { prisma } from "@/lib/prisma";

const FAREWELL_TITLE =
  "Я думаю пока мы на сегодня все с тобой";

async function main() {
  const project = await prisma.project.findFirst({
    where: { name: { contains: "Operator Project 2026-06-28" } },
    include: {
      tasks: {
        where: {
          OR: [
            { title: { contains: "на сегодня все" } },
            { title: FAREWELL_TITLE },
          ],
        },
        select: { id: true, title: true, lifecycle: true },
      },
    },
  });

  if (!project) {
    console.log("Project not found");
    return;
  }

  console.log("Project:", project.id, project.status);
  console.log("Misclassified tasks:", project.tasks);

  for (const task of project.tasks) {
    if (task.lifecycle === TaskLifecycle.CANCELED) continue;
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { lifecycle: TaskLifecycle.CANCELED },
    });
    await syncTaskBoardCard(updated);
    console.log("Canceled task:", task.id);
  }

  const queue = getOrchestrationQueue();
  let removed = 0;
  for (const state of ["waiting", "delayed", "paused"] as const) {
    const jobs = await queue.getJobs([state]);
    for (const job of jobs) {
      if (job.data?.projectId === project.id) {
        await job.remove();
        removed++;
      }
    }
  }
  console.log("Drained queue jobs for project:", removed);

  await prisma.project.update({
    where: { id: project.id },
    data: { status: "PAUSED" },
  });
  console.log("Project paused");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
