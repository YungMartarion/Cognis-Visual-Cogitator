import { emitSystemEvent } from "@/lib/events/emitter";
import {
  executeAgentTask,
  persistExecutionResult,
} from "@/lib/orchestration/agent-executor";
import { getActiveExecutorMode } from "@/lib/orchestration/cursor-config";
import { getAgentByRole, resolveAgentForTask } from "@/lib/orchestration/agents";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { enqueueOrchestration } from "@/lib/orchestration/queue";
import { spawnSubagent } from "@/lib/orchestration/subagent";
import { queueWave } from "@/lib/orchestration/wave";
import { prisma } from "@/lib/prisma";
import {
  AgentRole,
  AgentRunStatus,
  AgentStatus,
  ExecutionMode,
  ProjectStatus,
  TaskLifecycle,
} from "@/generated/prisma/client";

interface PlanTaskDef {
  title: string;
  description: string;
  acceptanceCriteria: string;
  role: AgentRole;
  priority: number;
  dependsOnTitles?: string[];
}

interface PlanEpicDef {
  title: string;
  description: string;
  priority: number;
  tasks: PlanTaskDef[];
}

function buildDefaultPlan(projectName: string): PlanEpicDef[] {
  return [
    {
      title: "Discovery & Architecture",
      description: `Planning and architecture for ${projectName}`,
      priority: 2,
      tasks: [
        {
          title: "Requirements intake",
          description: "Capture user stories, constraints, and success metrics",
          acceptanceCriteria: "Requirements brief approved by operator",
          role: AgentRole.PM,
          priority: 3,
        },
        {
          title: "Orchestration & wave plan",
          description: "Break scope into waves, dependencies, and agent routing",
          acceptanceCriteria: "Wave plan with role assignments documented",
          role: AgentRole.ORCHESTRATOR,
          priority: 2,
          dependsOnTitles: ["Requirements intake"],
        },
        {
          title: "Requirements & architecture",
          description: "Define scope, ADRs, and system boundaries",
          acceptanceCriteria: "Architecture doc and task breakdown approved",
          role: AgentRole.ARCHITECT,
          priority: 2,
          dependsOnTitles: ["Requirements intake"],
        },
        {
          title: "Options research",
          description: "Investigate libraries, patterns, and integration options",
          acceptanceCriteria: "Research memo with recommended approach",
          role: AgentRole.RESEARCHER,
          priority: 1,
          dependsOnTitles: ["Requirements & architecture"],
        },
        {
          title: "Technical spike",
          description: "Validate risky integrations and dependencies",
          acceptanceCriteria: "Spike report with go/no-go recommendation",
          role: AgentRole.TECH_LEAD,
          priority: 1,
          dependsOnTitles: ["Requirements & architecture", "Options research"],
        },
      ],
    },
    {
      title: "Implementation",
      description: "Parallel implementation tracks",
      priority: 1,
      tasks: [
        {
          title: "Backend implementation",
          description: "APIs, data layer, and orchestration hooks",
          acceptanceCriteria: "Backend endpoints pass smoke tests",
          role: AgentRole.BACKEND,
          priority: 1,
          dependsOnTitles: ["Requirements & architecture"],
        },
        {
          title: "Frontend implementation",
          description: "Operator UI surfaces and board views",
          acceptanceCriteria: "UI flows wired to APIs",
          role: AgentRole.FRONTEND,
          priority: 1,
          dependsOnTitles: ["Requirements & architecture"],
        },
        {
          title: "Fullstack integration",
          description: "Wire frontend to backend, shared types, and E2E paths",
          acceptanceCriteria: "Critical user flows work end-to-end",
          role: AgentRole.FULLSTACK,
          priority: 1,
          dependsOnTitles: ["Backend implementation", "Frontend implementation"],
        },
        {
          title: "DevOps setup",
          description: "CI, containers, and deployment config",
          acceptanceCriteria: "Pipeline runs green on main",
          role: AgentRole.DEVOPS,
          priority: 0,
          dependsOnTitles: ["Technical spike"],
        },
      ],
    },
    {
      title: "Quality & Delivery",
      description: "Verification and sign-off",
      priority: 0,
      tasks: [
        {
          title: "QA verification",
          description: "Test plan execution and regression checks",
          acceptanceCriteria: "Test report with pass verdict",
          role: AgentRole.QA,
          priority: 1,
          dependsOnTitles: [
            "Backend implementation",
            "Frontend implementation",
            "Fullstack integration",
          ],
        },
        {
          title: "Code review",
          description: "Reviewer sign-off on deliverables",
          acceptanceCriteria: "Review passed with no blockers",
          role: AgentRole.REVIEWER,
          priority: 1,
          dependsOnTitles: ["QA verification"],
        },
        {
          title: "Documentation",
          description: "Update README, runbooks, and API notes",
          acceptanceCriteria: "Docs merged and linked from project",
          role: AgentRole.DOCS,
          priority: 0,
          dependsOnTitles: ["Code review"],
        },
      ],
    },
  ];
}

export async function planProject(projectId: string) {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
  });

  if (
    project.status !== ProjectStatus.DRAFT &&
    project.status !== ProjectStatus.PLANNING
  ) {
    throw new Error(`Cannot plan project in status ${project.status}`);
  }

  const existingTasks = await prisma.task.count({ where: { projectId } });
  if (existingTasks > 0) {
    throw new Error("Project already has tasks — replanning not supported in MVP");
  }

  await prisma.project.update({
    where: { id: projectId },
    data: { status: ProjectStatus.PLANNING },
  });

  const plan = buildDefaultPlan(project.name);
  const titleToTaskId = new Map<string, string>();
  const createdTaskIds: string[] = [];
  const dependencyCount = { value: 0 };

  for (const epicDef of plan) {
    const epic = await prisma.epic.create({
      data: {
        projectId,
        title: epicDef.title,
        description: epicDef.description,
        priority: epicDef.priority,
      },
    });

    for (const taskDef of epicDef.tasks) {
      const agent = await getAgentByRole(projectId, taskDef.role);
      if (!agent) {
        throw new Error(`No agent for role ${taskDef.role} in project ${projectId}`);
      }

      const task = await prisma.task.create({
        data: {
          projectId,
          epicId: epic.id,
          title: taskDef.title,
          description: taskDef.description,
          acceptanceCriteria: taskDef.acceptanceCriteria,
          ownerAgentId: agent.id,
          lifecycle: TaskLifecycle.DECOMPOSED,
          priority: taskDef.priority,
        },
      });

      titleToTaskId.set(taskDef.title, task.id);
      createdTaskIds.push(task.id);
      await syncTaskBoardCard(task);
    }
  }

  for (const epicDef of plan) {
    for (const taskDef of epicDef.tasks) {
      if (!taskDef.dependsOnTitles?.length) continue;

      const dependentId = titleToTaskId.get(taskDef.title);
      if (!dependentId) continue;

      for (const blockingTitle of taskDef.dependsOnTitles) {
        const blockingId = titleToTaskId.get(blockingTitle);
        if (!blockingId) continue;

        await prisma.taskDependency.create({
          data: {
            dependentTaskId: dependentId,
            blockingTaskId: blockingId,
          },
        });
        dependencyCount.value += 1;
      }
    }
  }

  await prisma.project.update({
    where: { id: projectId },
    data: { status: ProjectStatus.AWAITING_APPROVAL },
  });

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: projectId,
    eventType: "ProjectPlanned",
    payload: {
      epicCount: plan.length,
      taskCount: createdTaskIds.length,
      dependencyCount: dependencyCount.value,
      executionMode: ExecutionMode.DAG,
    },
    correlationId: projectId,
  });

  return {
    epicCount: plan.length,
    taskCount: createdTaskIds.length,
    dependencyCount: dependencyCount.value,
    taskIds: createdTaskIds,
  };
}

export async function transitionTask(
  taskId: string,
  lifecycle: TaskLifecycle,
) {
  const task = await prisma.task.update({
    where: { id: taskId },
    data: { lifecycle },
  });
  await syncTaskBoardCard(task);
  return task;
}

export async function assignAgent(input: {
  projectId: string;
  taskId: string;
  agentId?: string;
  waveId?: string;
  correlationId?: string;
}) {
  const task = await prisma.task.findUniqueOrThrow({
    where: { id: input.taskId },
  });

  if (task.projectId !== input.projectId) {
    throw new Error("Task does not belong to project");
  }

  const agentId = await resolveAgentForTask(
    input.projectId,
    { id: task.id, ownerAgentId: task.ownerAgentId },
    input.agentId,
  );

  await prisma.task.update({
    where: { id: task.id },
    data: { ownerAgentId: agentId, lifecycle: TaskLifecycle.ASSIGNED },
  });

  await prisma.agent.update({
    where: { id: agentId },
    data: { status: AgentStatus.ASSIGNED },
  });

  const updated = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
  await syncTaskBoardCard(updated);

  await emitSystemEvent({
    aggregateType: "Task",
    aggregateId: task.id,
    eventType: "AgentAssigned",
    payload: {
      agentId,
      taskId: task.id,
      waveId: input.waveId,
    },
    correlationId: input.correlationId ?? input.projectId,
  });

  await enqueueOrchestration("run-agent", {
    projectId: input.projectId,
    taskId: task.id,
    agentId,
    waveId: input.waveId,
    correlationId: input.correlationId,
  });
}

export async function runAgent(input: {
  projectId: string;
  taskId: string;
  agentId: string;
  waveId?: string;
  correlationId?: string;
  spawnSubagent?: boolean;
}) {
  const { isSystemHalted } = await import("@/lib/orchestration/halt");
  if (await isSystemHalted()) {
    console.log("[orchestration] run-agent skipped — system halted");
    return;
  }

  const [task, agent] = await Promise.all([
    prisma.task.findUniqueOrThrow({ where: { id: input.taskId } }),
    prisma.agent.findUniqueOrThrow({ where: { id: input.agentId } }),
  ]);

  const run = await prisma.agentRun.create({
    data: {
      agentId: agent.id,
      taskId: task.id,
      status: AgentRunStatus.RUNNING,
      startedAt: new Date(),
    },
  });

  await prisma.task.update({
    where: { id: task.id },
    data: { lifecycle: TaskLifecycle.IN_PROGRESS },
  });

  await prisma.agent.update({
    where: { id: agent.id },
    data: { status: AgentStatus.RUNNING },
  });

  const inProgress = await prisma.task.findUniqueOrThrow({
    where: { id: task.id },
  });
  await syncTaskBoardCard(inProgress);

  const startedEvent = await emitSystemEvent({
    aggregateType: "AgentRun",
    aggregateId: run.id,
    eventType: "AgentStarted",
    payload: {
      agentId: agent.id,
      taskId: task.id,
      runId: run.id,
      waveId: input.waveId,
      executorSource: getActiveExecutorMode(),
    },
    correlationId: input.correlationId ?? input.projectId,
  });

  if (input.spawnSubagent) {
    await spawnSubagent({
      parentAgentId: agent.id,
      role: AgentRole.RESEARCHER,
      displayName: `${agent.displayName} · Research`,
      runId: run.id,
      correlationId: input.correlationId ?? input.projectId,
      causationId: startedEvent.id,
    });
  }

  const project = await prisma.project.findUniqueOrThrow({
    where: { id: input.projectId },
    select: { name: true },
  });

  const execution = await executeAgentTask({
    projectId: input.projectId,
    taskId: task.id,
    agentId: agent.id,
    runId: run.id,
    agentRole: agent.role,
    agentDisplayName: agent.displayName,
    taskTitle: task.title,
    taskDescription: task.description ?? "",
    acceptanceCriteria: task.acceptanceCriteria ?? "",
    projectName: project.name,
  });

  const { artifactIds } = await persistExecutionResult(
    {
      projectId: input.projectId,
      taskId: task.id,
      agentId: agent.id,
      runId: run.id,
      agentRole: agent.role,
      agentDisplayName: agent.displayName,
      taskTitle: task.title,
      taskDescription: task.description ?? "",
      acceptanceCriteria: task.acceptanceCriteria ?? "",
      projectName: project.name,
    },
    execution,
    getActiveExecutorMode(),
  );

  for (const artifactId of artifactIds) {
    await emitSystemEvent({
      aggregateType: "Artifact",
      aggregateId: artifactId,
      eventType: "ArtifactProduced",
      payload: {
        artifactId,
        taskId: task.id,
        agentId: agent.id,
        runId: run.id,
      },
      correlationId: input.correlationId ?? input.projectId,
      causationId: startedEvent.id,
    });
  }

  await prisma.agentRun.update({
    where: { id: run.id },
    data: {
      status: AgentRunStatus.COMPLETED,
      endedAt: new Date(),
    },
  });

  await prisma.task.update({
    where: { id: task.id },
    data: { lifecycle: TaskLifecycle.IN_REVIEW },
  });

  const reviewTask = await prisma.task.findUniqueOrThrow({
    where: { id: task.id },
  });
  await syncTaskBoardCard(reviewTask);

  await enqueueOrchestration("request-review", {
    projectId: input.projectId,
    taskId: task.id,
    agentId: agent.id,
    waveId: input.waveId,
    correlationId: input.correlationId,
  });
}

export async function requestReview(input: {
  projectId: string;
  taskId: string;
  agentId: string;
  waveId?: string;
  correlationId?: string;
}) {
  const task = await prisma.task.findUniqueOrThrow({
    where: { id: input.taskId },
  });

  const reviewer = await getAgentByRole(input.projectId, AgentRole.REVIEWER);

  await emitSystemEvent({
    aggregateType: "Task",
    aggregateId: task.id,
    eventType: "ReviewRequested",
    payload: {
      taskId: task.id,
      reviewerAgentId: reviewer?.id,
      runAgentId: input.agentId,
      waveId: input.waveId,
    },
    correlationId: input.correlationId ?? input.projectId,
  });

  // MVP: auto-pass review
  await prisma.review.create({
    data: {
      taskId: task.id,
      verdict: "PASSED",
      notes: "Auto-approved in MVP orchestration stub",
    },
  });

  await prisma.task.update({
    where: { id: task.id },
    data: { lifecycle: TaskLifecycle.DONE },
  });

  await prisma.agent.update({
    where: { id: input.agentId },
    data: { status: AgentStatus.IDLE },
  });

  const doneTask = await prisma.task.findUniqueOrThrow({
    where: { id: task.id },
  });
  await syncTaskBoardCard(doneTask);

  await emitSystemEvent({
    aggregateType: "Task",
    aggregateId: task.id,
    eventType: "ReviewPassed",
    payload: { taskId: task.id, reviewerAgentId: reviewer?.id },
    correlationId: input.correlationId ?? input.projectId,
  });

  await emitSystemEvent({
    aggregateType: "Task",
    aggregateId: task.id,
    eventType: "TaskCompleted",
    payload: { taskId: task.id, agentId: input.agentId, projectId: input.projectId },
    correlationId: input.correlationId ?? input.projectId,
  });

  await maybeCompleteProject(input.projectId);
  await queueWave(input.projectId, {
    correlationId: input.correlationId,
  }).catch(() => {
    // No more runnable tasks — wave queue may be empty
  });
}

async function maybeCompleteProject(projectId: string) {
  const [total, done] = await Promise.all([
    prisma.task.count({ where: { projectId } }),
    prisma.task.count({
      where: { projectId, lifecycle: TaskLifecycle.DONE },
    }),
  ]);

  if (total > 0 && total === done) {
    await prisma.project.update({
      where: { id: projectId },
      data: { status: ProjectStatus.COMPLETED },
    });

    await emitSystemEvent({
      aggregateType: "Project",
      aggregateId: projectId,
      eventType: "ProjectCompleted",
      payload: { taskCount: total },
      correlationId: projectId,
    });
  }
}

export async function enqueuePlanProject(projectId: string) {
  await enqueueOrchestration("plan-project", { projectId, correlationId: projectId });
}

export { queueWave };
