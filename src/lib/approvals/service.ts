import { emitSystemEvent } from "@/lib/events/emitter";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { queueWave } from "@/lib/orchestration/wave";
import { prisma } from "@/lib/prisma";
import {
  ApprovalStatus,
  ExecutionMode,
  ProjectStatus,
  TaskLifecycle,
} from "@/generated/prisma/client";

export async function createApprovalRequest(input: {
  projectId: string;
  title?: string;
  description?: string;
  executionMode?: ExecutionMode;
}) {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: input.projectId },
    include: { _count: { select: { tasks: true, epics: true } } },
  });

  if (project.status !== ProjectStatus.AWAITING_APPROVAL) {
    throw new Error(
      `Project must be AWAITING_APPROVAL to request approval (current: ${project.status})`,
    );
  }

  const pending = await prisma.approvalRequest.findFirst({
    where: { projectId: input.projectId, status: ApprovalStatus.PENDING },
  });
  if (pending) {
    return pending;
  }

  const executionMode = input.executionMode ?? ExecutionMode.DAG;

  const approval = await prisma.approvalRequest.create({
    data: {
      projectId: input.projectId,
      title: input.title ?? `Launch plan: ${project.name}`,
      description:
        input.description ??
        `${project._count.epics} epics, ${project._count.tasks} tasks ready for operator review`,
      status: ApprovalStatus.PENDING,
      payload: { executionMode },
    },
  });

  await prisma.task.updateMany({
    where: {
      projectId: input.projectId,
      lifecycle: TaskLifecycle.DECOMPOSED,
    },
    data: { lifecycle: TaskLifecycle.AWAITING_APPROVAL },
  });

  const awaitingTasks = await prisma.task.findMany({
    where: { projectId: input.projectId, lifecycle: TaskLifecycle.AWAITING_APPROVAL },
  });
  for (const task of awaitingTasks) {
    await syncTaskBoardCard(task);
  }

  await emitSystemEvent({
    aggregateType: "ApprovalRequest",
    aggregateId: approval.id,
    eventType: "ApprovalRequested",
    payload: {
      projectId: input.projectId,
      title: approval.title,
      executionMode,
      taskCount: project._count.tasks,
    },
    correlationId: input.projectId,
  });

  return approval;
}

export async function approveRequest(
  approvalId: string,
  options: { executionMode?: ExecutionMode } = {},
) {
  const approval = await prisma.approvalRequest.findUniqueOrThrow({
    where: { id: approvalId },
  });

  if (approval.status !== ApprovalStatus.PENDING) {
    throw new Error(`Approval already ${approval.status.toLowerCase()}`);
  }

  const payload = approval.payload as { executionMode?: ExecutionMode };
  const executionMode =
    options.executionMode ?? payload.executionMode ?? ExecutionMode.DAG;

  const updated = await prisma.approvalRequest.update({
    where: { id: approvalId },
    data: {
      status: ApprovalStatus.APPROVED,
      resolvedAt: new Date(),
      payload: { ...payload, executionMode },
    },
  });

  await prisma.project.update({
    where: { id: approval.projectId },
    data: { status: ProjectStatus.ACTIVE },
  });

  await prisma.task.updateMany({
    where: {
      projectId: approval.projectId,
      lifecycle: TaskLifecycle.AWAITING_APPROVAL,
    },
    data: { lifecycle: TaskLifecycle.APPROVED },
  });

  const approvedTasks = await prisma.task.findMany({
    where: { projectId: approval.projectId, lifecycle: TaskLifecycle.APPROVED },
  });
  for (const task of approvedTasks) {
    await syncTaskBoardCard(task);
  }

  const grantedEvent = await emitSystemEvent({
    aggregateType: "ApprovalRequest",
    aggregateId: approvalId,
    eventType: "ApprovalGranted",
    payload: {
      projectId: approval.projectId,
      executionMode,
    },
    correlationId: approval.projectId,
  });

  await queueWave(approval.projectId, {
    executionMode,
    correlationId: approval.projectId,
    causationId: grantedEvent.id,
  });

  return updated;
}

export async function rejectRequest(approvalId: string, reason?: string) {
  const approval = await prisma.approvalRequest.findUniqueOrThrow({
    where: { id: approvalId },
  });

  if (approval.status !== ApprovalStatus.PENDING) {
    throw new Error(`Approval already ${approval.status.toLowerCase()}`);
  }

  const updated = await prisma.approvalRequest.update({
    where: { id: approvalId },
    data: {
      status: ApprovalStatus.REJECTED,
      resolvedAt: new Date(),
      payload: {
        ...(approval.payload as object),
        rejectionReason: reason,
      },
    },
  });

  await prisma.project.update({
    where: { id: approval.projectId },
    data: { status: ProjectStatus.PLANNING },
  });

  await emitSystemEvent({
    aggregateType: "ApprovalRequest",
    aggregateId: approvalId,
    eventType: "ApprovalRejected",
    payload: {
      projectId: approval.projectId,
      reason,
    },
    correlationId: approval.projectId,
  });

  return updated;
}

export async function listApprovals(status?: ApprovalStatus) {
  return prisma.approvalRequest.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, name: true, status: true } },
    },
  });
}
