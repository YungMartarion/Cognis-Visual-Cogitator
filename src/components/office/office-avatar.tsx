import type { CSSProperties } from "react";
import type { AgentRole, AgentStatus } from "@/generated/prisma/client";

/** 8×8 pixel sprites — '#' on, '.' off */
const ROLE_SPRITES: Record<AgentRole, string[]> = {
  ORCHESTRATOR: [
    "..####..",
    ".######.",
    "##.##.##",
    "########",
    "..####..",
    ".##..##.",
    ".##..##.",
    "........",
  ],
  PM: [
    "........",
    ".######.",
    "#.#..#.#",
    "#.#..#.#",
    "#.#..#.#",
    ".######.",
    "..####..",
    "........",
  ],
  ARCHITECT: [
    "........",
    "...##...",
    "..####..",
    ".######.",
    "########",
    ".##..##.",
    ".##..##.",
    "........",
  ],
  TECH_LEAD: [
    "........",
    ".######.",
    "#......#",
    "#.####.#",
    "#.####.#",
    "#......#",
    ".######.",
    "........",
  ],
  BACKEND: [
    "........",
    ".##..##.",
    ".##..##.",
    ".######.",
    ".##..##.",
    ".##..##.",
    ".######.",
    "........",
  ],
  FRONTEND: [
    "........",
    ".######.",
    "#......#",
    "#.####.#",
    "#.#..#.#",
    "#.####.#",
    "#......#",
    ".######.",
  ],
  FULLSTACK: [
    "........",
    ".##..##.",
    ".######.",
    ".##..##.",
    ".##..##.",
    ".######.",
    ".##..##.",
    "........",
  ],
  QA: [
    "........",
    "..####..",
    ".#....#.",
    ".#..#.#.",
    ".#.#..#.",
    ".#....#.",
    "..####..",
    "........",
  ],
  REVIEWER: [
    "........",
    ".######.",
    "#.#..#.#",
    "#..##..#",
    "#..##..#",
    "#.#..#.#",
    ".######.",
    "........",
  ],
  RESEARCHER: [
    "........",
    "...##...",
    "..#..#..",
    ".#....#.",
    "#......#",
    ".#....#.",
    "..#..#..",
    "...##...",
  ],
  DEVOPS: [
    "........",
    ".######.",
    "#..##..#",
    "#.####.#",
    "#.####.#",
    "#..##..#",
    ".######.",
    "........",
  ],
  DOCS: [
    "........",
    ".######.",
    "#......#",
    "#......#",
    "#......#",
    "#......#",
    ".######.",
    "........",
  ],
};

const STATUS_CLASS: Record<AgentStatus, string> = {
  IDLE: "office-avatar-idle",
  ASSIGNED: "office-avatar-live",
  RUNNING: "office-avatar-running",
  BLOCKED: "office-avatar-blocked",
  REVIEWING: "office-avatar-live",
  DONE: "office-avatar-idle",
  FAILED: "office-avatar-failed",
  PAUSED: "office-avatar-idle",
};

interface OfficeAvatarProps {
  role: AgentRole;
  status: AgentStatus;
}

export function OfficeAvatar({ role, status }: OfficeAvatarProps) {
  const sprite = ROLE_SPRITES[role];

  return (
    <div
      className={`office-avatar ${STATUS_CLASS[status]}`}
      aria-hidden
    >
      {sprite.map((row, y) =>
        row.split("").map((cell, x) =>
          cell === "#" ? (
            <span
              key={`${y}-${x}`}
              className="office-avatar-pixel"
              style={{ "--px": x, "--py": y } as CSSProperties}
            />
          ) : null,
        ),
      )}
    </div>
  );
}
