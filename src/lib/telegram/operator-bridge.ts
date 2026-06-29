import {
  AgentRole,
  ProjectStatus,
  TaskLifecycle,
} from "@/generated/prisma/client";
import { emitSystemEvent } from "@/lib/events/emitter";
import { getAgentByRole } from "@/lib/orchestration/agents";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { queueWave } from "@/lib/orchestration/wave";
import {
  approveDiscoveryGate,
  type DiscoveryGateId,
} from "@/lib/projects/discovery";
import { prisma } from "@/lib/prisma";
import {
  parseOperatorIntent,
  type OperatorIntent,
} from "@/lib/telegram/operator-intent";

export type BridgeResult = {
  intent: OperatorIntent;
  projectId: string;
  projectName: string;
  taskId?: string;
  taskTitle?: string;
  ownerRole?: AgentRole;
  waveId?: string;
  queuedCount?: number;
  projectReactivated?: boolean;
  gate?: DiscoveryGateId;
  gateApproved?: boolean;
  skipped?: string;
  error?: string;
};

async function ensureProjectRunnable(projectId: string): Promise<{
  reactivated: boolean;
  status: ProjectStatus;
}> {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { status: true },
  });

  if (project.status === ProjectStatus.ACTIVE) {
    return { reactivated: false, status: project.status };
  }

  if (
    project.status === ProjectStatus.COMPLETED ||
    project.status === ProjectStatus.PAUSED
  ) {
    await prisma.project.update({
      where: { id: projectId },
      data: { status: ProjectStatus.ACTIVE },
    });
    return { reactivated: true, status: ProjectStatus.ACTIVE };
  }

  return { reactivated: false, status: project.status };
}

type BridgeSource = "telegram" | "app" | "api";

async function createOperatorTask(input: {
  projectId: string;
  title: string;
  description: string;
  acceptanceCriteria?: string;
  ownerRole: AgentRole;
  causationId?: string;
  source?: BridgeSource;
}) {
  const agent = await getAgentByRole(input.projectId, input.ownerRole);

  const task = await prisma.task.create({
    data: {
      projectId: input.projectId,
      title: input.title,
      description: input.description,
      acceptanceCriteria: input.acceptanceCriteria,
      ownerAgentId: agent?.id,
      lifecycle: TaskLifecycle.APPROVED,
      priority: 10,
    },
  });

  await syncTaskBoardCard(task);

  await emitSystemEvent({
    aggregateType: "Task",
    aggregateId: task.id,
    eventType: "TaskCreated",
    payload: {
      projectId: input.projectId,
      title: task.title,
      lifecycle: task.lifecycle,
      ownerRole: input.ownerRole,
      source: input.source ?? "telegram",
    },
    correlationId: input.projectId,
    causationId: input.causationId,
  });

  return { task, ownerAgent: agent };
}

export function formatBridgeSummary(result: BridgeResult): string {
  if (result.error) {
    return `Оркестрация: ошибка — ${result.error}`;
  }

  if (result.skipped) {
    return `Оркестрация: ${result.skipped}`;
  }

  const lines: string[] = ["Оркестрация:"];

  if (result.projectReactivated) {
    lines.push(`Проект «${result.projectName}» снова ACTIVE.`);
  }

  if (result.gateApproved && result.gate) {
    const label = result.gate === "g1" ? "G1 (requirements)" : "G2 (architecture)";
    lines.push(`Gate ${label} approved.`);
  }

  if (result.taskId && result.taskTitle) {
    lines.push(
      `Задача: «${result.taskTitle}» → ${result.ownerRole ?? "TECH_LEAD"} (${result.taskId.slice(0, 8)}…)`,
    );
  }

  if (result.waveId !== undefined) {
    lines.push(
      `Волна ${result.waveId}: в очереди ${result.queuedCount ?? 0} задач.`,
    );
  }

  return lines.join("\n");
}

export async function executeOperatorBridge(input: {
  projectId: string;
  projectName: string;
  message: string;
  causationId?: string;
  source?: BridgeSource;
}): Promise<BridgeResult> {
  const intent = parseOperatorIntent(input.message);
  const source = input.source ?? "telegram";
  const base: BridgeResult = {
    intent,
    projectId: input.projectId,
    projectName: input.projectName,
  };

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: input.projectId,
    eventType: "OperatorCommandReceived",
    payload: {
      projectId: input.projectId,
      intent: intent.action,
      preview: input.message.slice(0, 200),
      source,
    },
    correlationId: input.projectId,
    causationId: input.causationId,
  });

  if (intent.action === "chat_only") {
    const skipped =
      intent.reason === "status_or_help"
        ? "вопрос — отвечаю в чате без новой задачи"
        : intent.reason === "conversational"
          ? "короткий ответ — без новой задачи"
          : "сообщение без рабочего приказа";
    return {
      ...base,
      skipped,
    };
  }

  if (intent.action === "session_end") {
    await prisma.project.update({
      where: { id: input.projectId },
      data: { status: ProjectStatus.PAUSED },
    });
    await emitSystemEvent({
      aggregateType: "Project",
      aggregateId: input.projectId,
      eventType: "ProjectPaused",
      payload: { projectId: input.projectId, source: `${source}-session-end` },
      correlationId: input.projectId,
      causationId: input.causationId,
    });
    return {
      ...base,
      skipped: "сессия завершена — проект на паузе до /resume",
    };
  }

  if (intent.action === "project_creation_hint") {
    return {
      ...base,
      skipped: "проекты создаются только в UI — см. Projects → Create Project",
    };
  }

  if (
    intent.action === "approve_requirements" ||
    intent.action === "approve_architecture"
  ) {
    const gate: DiscoveryGateId =
      intent.action === "approve_requirements" ? "g1" : "g2";

    try {
      const { reactivated, status } = await ensureProjectRunnable(input.projectId);
      if (status !== ProjectStatus.ACTIVE) {
        return {
          ...base,
          error: `Проект ${status}. Нужен Plan → Approve или /resume.`,
        };
      }

      const approval = await approveDiscoveryGate(input.projectId, gate, {
        source,
        queueWaveAfter: gate === "g2",
        causationId: input.causationId,
        skipReadinessCheck: true,
      });

      if (!approval.ok) {
        return { ...base, gate, error: approval.error };
      }

      return {
        ...base,
        gate,
        gateApproved: true,
        waveId: approval.wave?.waveId,
        queuedCount: approval.wave?.queuedCount,
        projectReactivated: reactivated,
      };
    } catch (err) {
      return {
        ...base,
        gate,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  try {
    const { reactivated, status } = await ensureProjectRunnable(input.projectId);

    if (status !== ProjectStatus.ACTIVE) {
      return {
        ...base,
        error: `Проект ${status}. Нужен Plan → Approve или /resume.`,
      };
    }

    let taskId: string | undefined;
    let taskTitle: string | undefined;
    let ownerRole: AgentRole | undefined;

    if (intent.action === "create_task") {
      const { task } = await createOperatorTask({
        projectId: input.projectId,
        title: intent.title,
        description: intent.description,
        acceptanceCriteria: intent.acceptanceCriteria,
        ownerRole: intent.ownerRole,
        causationId: input.causationId,
        source,
      });
      taskId = task.id;
      taskTitle = task.title;
      ownerRole = intent.ownerRole;
    }

    const wave = await queueWave(input.projectId, {
      correlationId: input.projectId,
      causationId: input.causationId ?? taskId,
      source,
    });

    return {
      ...base,
      taskId,
      taskTitle,
      ownerRole,
      waveId: wave.waveId,
      queuedCount: wave.queuedCount,
      projectReactivated: reactivated,
    };
  } catch (err) {
    return {
      ...base,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
