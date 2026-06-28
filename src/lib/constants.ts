import {
  AgentRole,
  BoardColumnKey,
  type Prisma,
} from "@/generated/prisma/client";
import { AGENT_ROLE_LABELS as ROLE_LABELS } from "@/lib/agent-labels";

export const AGENT_ROLE_LABELS: Record<AgentRole, string> = ROLE_LABELS as Record<
  AgentRole,
  string
>;

export const DEFAULT_AGENT_ROLES: AgentRole[] = [
  AgentRole.ORCHESTRATOR,
  AgentRole.PM,
  AgentRole.ARCHITECT,
  AgentRole.TECH_LEAD,
  AgentRole.BACKEND,
  AgentRole.FRONTEND,
  AgentRole.FULLSTACK,
  AgentRole.QA,
  AgentRole.REVIEWER,
  AgentRole.RESEARCHER,
  AgentRole.DEVOPS,
  AgentRole.DOCS,
];

export const BOARD_COLUMNS: {
  key: BoardColumnKey;
  label: string;
  position: number;
}[] = [
  { key: BoardColumnKey.BACKLOG, label: "Backlog", position: 0 },
  { key: BoardColumnKey.READY, label: "Ready", position: 1 },
  { key: BoardColumnKey.IN_PROGRESS, label: "In Progress", position: 2 },
  { key: BoardColumnKey.BLOCKED, label: "Blocked", position: 3 },
  { key: BoardColumnKey.REVIEW, label: "Review", position: 4 },
  { key: BoardColumnKey.DONE, label: "Done", position: 5 },
  { key: BoardColumnKey.FAILED, label: "Failed", position: 6 },
];

export const NAV_ITEMS = [
  { href: "/", label: "Mission Control", icon: "◉" },
  { href: "/projects", label: "Projects", icon: "▣" },
  { href: "/agents", label: "Agents", icon: "◎" },
  { href: "/approvals", label: "Approvals", icon: "✓" },
  { href: "/artifacts", label: "Artifacts", icon: "◈" },
  { href: "/events", label: "Events", icon: "≡" },
  { href: "/canvas", label: "Canvas", icon: "◇" },
  { href: "/office", label: "Office", icon: "⌂" },
  { href: "/settings", label: "Settings", icon: "⚙" },
] as const;

export async function seedProjectAgents(
  tx: Prisma.TransactionClient,
  projectId: string,
) {
  return Promise.all(
    DEFAULT_AGENT_ROLES.map((role) =>
      tx.agent.create({
        data: {
          projectId,
          role,
          displayName: AGENT_ROLE_LABELS[role],
        },
      }),
    ),
  );
}

export async function seedGlobalBoard(
  tx: Prisma.TransactionClient,
  projectId: string,
) {
  const board = await tx.board.create({
    data: {
      projectId,
      name: "Global Board",
      isGlobal: true,
    },
  });

  await Promise.all(
    BOARD_COLUMNS.map((col) =>
      tx.boardColumn.create({
        data: {
          boardId: board.id,
          key: col.key,
          label: col.label,
          position: col.position,
        },
      }),
    ),
  );

  return board;
}

export async function seedAgentBoard(
  tx: Prisma.TransactionClient,
  projectId: string,
  agentId: string,
  displayName: string,
) {
  const board = await tx.board.create({
    data: {
      projectId,
      agentId,
      name: `${displayName} Board`,
      isGlobal: false,
    },
  });

  await Promise.all(
    BOARD_COLUMNS.map((col) =>
      tx.boardColumn.create({
        data: {
          boardId: board.id,
          key: col.key,
          label: col.label,
          position: col.position,
        },
      }),
    ),
  );

  return board;
}

export async function seedProjectAgentBoards(
  tx: Prisma.TransactionClient,
  projectId: string,
) {
  const agents = await tx.agent.findMany({
    where: { projectId },
    select: { id: true, displayName: true },
  });

  return Promise.all(
    agents.map((agent) =>
      seedAgentBoard(tx, projectId, agent.id, agent.displayName),
    ),
  );
}
