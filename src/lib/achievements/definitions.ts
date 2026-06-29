import type { AgentRole, AchievementTier } from "@/generated/prisma/client";

export type AchievementRule =
  | { type: "tasks_done"; min: number }
  | { type: "runs_completed"; min: number }
  | { type: "review_pass_rate"; min: number; minReviews: number }
  | { type: "consecutive_completions"; min: number }
  | { type: "role_tasks"; role: AgentRole; min: number };

export interface AchievementCatalogEntry {
  id: string;
  title: string;
  description: string;
  icon: string;
  tier: AchievementTier;
  sortOrder: number;
  rule: AchievementRule;
}

const ROLE_ACHIEVEMENTS: AchievementCatalogEntry[] = (
  [
    {
      role: "ORCHESTRATOR" as const,
      id: "role_orchestrator",
      title: "Grand Strategos",
      description: "Complete 3 missions as Root Orchestrator",
      icon: "stratagem",
      tier: "GOLD" as const,
    },
    {
      role: "PM" as const,
      id: "role_pm",
      title: "Seneschal of the Throne",
      description: "Complete 3 missions as Project Magister",
      icon: "banner",
      tier: "SILVER" as const,
    },
    {
      role: "ARCHITECT" as const,
      id: "role_architect",
      title: "Magos Architect",
      description: "Complete 3 missions as System Architect",
      icon: "crown",
      tier: "GOLD" as const,
    },
    {
      role: "TECH_LEAD" as const,
      id: "role_tech_lead",
      title: "Tech-Priest Dominus",
      description: "Complete 3 missions as Tech Lead",
      icon: "cog",
      tier: "GOLD" as const,
    },
    {
      role: "BACKEND" as const,
      id: "role_backend",
      title: "Enginseer Primaris",
      description: "Complete 3 missions as Backend Enginseer",
      icon: "forge",
      tier: "SILVER" as const,
    },
    {
      role: "FRONTEND" as const,
      id: "role_frontend",
      title: "Artificer of the Vox",
      description: "Complete 3 missions as Frontend Artificer",
      icon: "vox",
      tier: "SILVER" as const,
    },
    {
      role: "FULLSTACK" as const,
      id: "role_fullstack",
      title: "Omnissiah's Chosen",
      description: "Complete 3 missions as Fullstack Tech-Adept",
      icon: "cog_alt",
      tier: "GOLD" as const,
    },
    {
      role: "QA" as const,
      id: "role_qa",
      title: "Inquisitorial Scrutiny",
      description: "Complete 3 missions as QA Inquisitor",
      icon: "eye",
      tier: "SILVER" as const,
    },
    {
      role: "REVIEWER" as const,
      id: "role_reviewer",
      title: "Arbites Verdict",
      description: "Complete 3 missions as Lex Reviewer",
      icon: "purity_seal",
      tier: "SILVER" as const,
    },
    {
      role: "RESEARCHER" as const,
      id: "role_researcher",
      title: "Savant Militant",
      description: "Complete 3 missions as Research Savant",
      icon: "quill",
      tier: "BRONZE" as const,
    },
    {
      role: "DEVOPS" as const,
      id: "role_devops",
      title: "Master of the Forge",
      description: "Complete 3 missions as DevOps Magos",
      icon: "forge",
      tier: "GOLD" as const,
    },
    {
      role: "DOCS" as const,
      id: "role_docs",
      title: "Scriptorium Adept",
      description: "Complete 3 missions as Docs Scriptorian",
      icon: "scroll",
      tier: "BRONZE" as const,
    },
  ] satisfies Array<{
    role: AgentRole;
    id: string;
    title: string;
    description: string;
    icon: string;
    tier: AchievementTier;
  }>
).map((entry, index) => ({
  id: entry.id,
  title: entry.title,
  description: entry.description,
  icon: entry.icon,
  tier: entry.tier,
  sortOrder: 10 + index,
  rule: { type: "role_tasks" as const, role: entry.role, min: 3 },
}));

export const ACHIEVEMENT_CATALOG: AchievementCatalogEntry[] = [
  {
    id: "first_task",
    title: "First Blood for the Emperor",
    description: "Complete your first mission in service of the Cogitator",
    icon: "skull",
    tier: "BRONZE",
    sortOrder: 1,
    rule: { type: "tasks_done", min: 1 },
  },
  {
    id: "task_veteran",
    title: "Veteran of the Long War",
    description: "Complete 5 missions without faltering",
    icon: "chain",
    tier: "SILVER",
    sortOrder: 2,
    rule: { type: "tasks_done", min: 5 },
  },
  {
    id: "task_legend",
    title: "Hero of the Imperium",
    description: "Complete 10 missions — glory to the Omnissiah",
    icon: "aquilla",
    tier: "GOLD",
    sortOrder: 3,
    rule: { type: "tasks_done", min: 10 },
  },
  {
    id: "clean_review",
    title: "Purity Seal Approved",
    description: "Maintain 90%+ review pass rate (minimum 3 audits)",
    icon: "purity_seal",
    tier: "SILVER",
    sortOrder: 4,
    rule: { type: "review_pass_rate", min: 0.9, minReviews: 3 },
  },
  {
    id: "run_marathon",
    title: "Crusade March",
    description: "Complete 5 agent runs in unbroken service",
    icon: "banner",
    tier: "BRONZE",
    sortOrder: 5,
    rule: { type: "runs_completed", min: 5 },
  },
  {
    id: "run_ultra",
    title: "Indomitus Crusade",
    description: "Complete 10 agent runs — the Long March endures",
    icon: "flame",
    tier: "GOLD",
    sortOrder: 6,
    rule: { type: "runs_completed", min: 10 },
  },
  {
    id: "streak_5",
    title: "Righteous Fury",
    description: "Complete 5 missions in a row without failure",
    icon: "bolt",
    tier: "SILVER",
    sortOrder: 7,
    rule: { type: "consecutive_completions", min: 5 },
  },
  ...ROLE_ACHIEVEMENTS,
];
