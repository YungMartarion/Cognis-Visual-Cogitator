import { AgentRole } from "@/generated/prisma/client";

export function roleGuidance(role: AgentRole): string {
  switch (role) {
    case AgentRole.ORCHESTRATOR:
      return "Coordinate scope, break work into waves, and summarize dependencies.";
    case AgentRole.PM:
      return "Clarify requirements, user stories, and acceptance criteria alignment.";
    case AgentRole.ARCHITECT:
      return "Produce architecture decisions, module boundaries, and ADR-style rationale.";
    case AgentRole.TECH_LEAD:
      return "Define implementation approach, conventions, and task sequencing.";
    case AgentRole.BACKEND:
      return "Implement server-side logic, APIs, and data layer changes in the repo.";
    case AgentRole.FRONTEND:
      return "Implement UI components, routes, and client-side behavior in the repo.";
    case AgentRole.FULLSTACK:
      return "Implement end-to-end features across frontend and backend.";
    case AgentRole.QA:
      return "Write or update tests, document coverage gaps, and report test results.";
    case AgentRole.REVIEWER:
      return "Review changes against acceptance criteria; note risks and follow-ups.";
    case AgentRole.RESEARCHER:
      return "Investigate options, cite sources, and recommend an approach.";
    case AgentRole.DEVOPS:
      return "Update CI, deployment, infra scripts, and operational runbooks.";
    case AgentRole.DOCS:
      return "Update documentation, README sections, and inline comments as needed.";
    default:
      return "Complete the assigned task with concrete, reviewable output.";
  }
}
