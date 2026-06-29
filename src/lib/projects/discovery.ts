import { existsSync, readdirSync } from "fs";
import { join } from "path";
import { MemoryScope } from "@/generated/prisma/client";
import { emitSystemEvent } from "@/lib/events/emitter";
import { queueWave } from "@/lib/orchestration/wave";
import {
  PROJECT_DOCS_ROOT,
  resolveProjectDocsSlug,
} from "@/lib/projects/slug";
import { publishRealtime } from "@/lib/realtime/socket";
import { prisma } from "@/lib/prisma";

export type DiscoveryGateId = "g1" | "g2";
export type GateState = "pending" | "ready" | "approved";

export interface DiscoveryDocument {
  id: string;
  title: string;
  relativePath: string;
  artifactId?: string;
  existsOnDisk: boolean;
}

export interface DiscoveryGate {
  id: DiscoveryGateId;
  labelEn: string;
  labelRu: string;
  state: GateState;
  approvedAt: string | null;
  documents: DiscoveryDocument[];
}

export interface ProjectDiscoveryStatus {
  projectId: string;
  projectName: string;
  projectSlug: string;
  docsRoot: string;
  phase: "discovery" | "implementation" | "complete";
  gates: {
    g1: DiscoveryGate;
    g2: DiscoveryGate;
  };
  canApproveG1: boolean;
  canApproveG2: boolean;
}

const G1_FILES = ["requirements-brief.md"] as const;
const G2_FILES = ["architecture.md", "task-breakdown.md", "wave-plan.md"] as const;

function fileExists(relativePath: string): boolean {
  return existsSync(join(process.cwd(), relativePath));
}

function titleFromPath(relativePath: string): string {
  const base = relativePath.split("/").pop() ?? relativePath;
  return base.replace(/\.md$/i, "").replace(/-/g, " ");
}

async function readGateMemory(projectId: string, gate: DiscoveryGateId) {
  return prisma.memoryEntry.findFirst({
    where: {
      projectId,
      scope: MemoryScope.WORKSPACE,
      key: `gate:${gate}`,
    },
    orderBy: { updatedAt: "desc" },
  });
}

function isGateApproved(content: string | undefined): boolean {
  if (!content) return false;
  const normalized = content.trim().toLowerCase();
  if (normalized === "approved" || normalized === "true") return true;
  if (normalized.includes('"approved":true') || normalized.includes('"approved": true')) {
    return true;
  }
  if (normalized.startsWith("approved:")) return true;
  try {
    const parsed = JSON.parse(content) as { approved?: boolean };
    return Boolean(parsed.approved);
  } catch {
    return false;
  }
}

function parseApprovedAt(content: string): string | null {
  const match = content.match(/approved:(\d{4}-\d{2}-\d{2}[^|\s]*)/i);
  if (match?.[1]) return match[1];
  try {
    const parsed = JSON.parse(content) as { approvedAt?: string };
    return parsed.approvedAt ?? null;
  } catch {
    return null;
  }
}

async function loadDocuments(
  projectId: string,
  projectSlug: string,
  relativePaths: readonly string[],
): Promise<DiscoveryDocument[]> {
  const artifacts = await prisma.artifact.findMany({
    where: { projectId },
    select: { id: true, title: true, content: true },
    orderBy: { createdAt: "desc" },
  });

  return relativePaths.map((fileName) => {
    const relativePath = `${PROJECT_DOCS_ROOT}/${projectSlug}/${fileName}`;
    const artifact = artifacts.find((a) => {
      const title = a.title.toLowerCase();
      const key = fileName.replace(/\.md$/i, "").toLowerCase();
      return title.includes(key) || (a.content?.includes(relativePath) ?? false);
    });

    return {
      id: fileName,
      title: titleFromPath(fileName),
      relativePath,
      artifactId: artifact?.id,
      existsOnDisk: fileExists(relativePath),
    };
  });
}

async function loadAdrDocuments(
  projectId: string,
  projectSlug: string,
): Promise<DiscoveryDocument[]> {
  const adrDir = join(process.cwd(), PROJECT_DOCS_ROOT, projectSlug, "adrs");
  if (!existsSync(adrDir)) return [];

  const artifacts = await prisma.artifact.findMany({
    where: { projectId },
    select: { id: true, title: true },
    orderBy: { createdAt: "desc" },
  });

  return readdirSync(adrDir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((fileName) => {
      const relativePath = `${PROJECT_DOCS_ROOT}/${projectSlug}/adrs/${fileName}`;
      const artifact = artifacts.find((a) =>
        a.title.toLowerCase().includes(fileName.replace(/\.md$/i, "")),
      );
      return {
        id: `adr:${fileName}`,
        title: titleFromPath(fileName),
        relativePath,
        artifactId: artifact?.id,
        existsOnDisk: true,
      };
    });
}

function gateState(
  approved: boolean,
  docsReady: boolean,
): GateState {
  if (approved) return "approved";
  if (docsReady) return "ready";
  return "pending";
}

function derivePhase(g1: GateState, g2: GateState): ProjectDiscoveryStatus["phase"] {
  if (g2 === "approved") return "implementation";
  if (g1 === "approved") return "discovery";
  return "discovery";
}

export async function getProjectDiscoveryStatus(
  projectId: string,
): Promise<ProjectDiscoveryStatus | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true },
  });
  if (!project) return null;

  const projectSlug = resolveProjectDocsSlug(project.name);
  const docsRoot = `${PROJECT_DOCS_ROOT}/${projectSlug}`;

  const [g1Memory, g2Memory, g1Docs, g2Docs, adrDocs] = await Promise.all([
    readGateMemory(projectId, "g1"),
    readGateMemory(projectId, "g2"),
    loadDocuments(projectId, projectSlug, G1_FILES),
    loadDocuments(projectId, projectSlug, G2_FILES),
    loadAdrDocuments(projectId, projectSlug),
  ]);

  const g1Approved = isGateApproved(g1Memory?.content);
  const g2Approved = isGateApproved(g2Memory?.content);
  const g1DocsReady = g1Docs.some((d) => d.existsOnDisk);
  const g2DocsReady =
    g2Docs.some((d) => d.existsOnDisk) && adrDocs.length > 0;

  const g1State = gateState(g1Approved, g1DocsReady);
  const g2State = gateState(g2Approved, g2DocsReady);

  const gates = {
    g1: {
      id: "g1" as const,
      labelEn: "G1 — Requirements",
      labelRu: "G1 — Требования",
      state: g1State,
      approvedAt: g1Approved ? parseApprovedAt(g1Memory!.content) : null,
      documents: g1Docs,
    },
    g2: {
      id: "g2" as const,
      labelEn: "G2 — Architecture",
      labelRu: "G2 — Архитектура",
      state: g2State,
      approvedAt: g2Approved ? parseApprovedAt(g2Memory!.content) : null,
      documents: [...g2Docs, ...adrDocs],
    },
  };

  return {
    projectId: project.id,
    projectName: project.name,
    projectSlug,
    docsRoot,
    phase: derivePhase(g1State, g2State),
    gates,
    canApproveG1: g1State === "ready",
    canApproveG2: g1State === "approved" && g2State === "ready",
  };
}

export async function listProjectsWithDiscovery(limit = 5) {
  const projects = await prisma.project.findMany({
    where: { status: { in: ["ACTIVE", "DRAFT", "PLANNING", "AWAITING_APPROVAL"] } },
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: { id: true },
  });

  const statuses = await Promise.all(
    projects.map((p) => getProjectDiscoveryStatus(p.id)),
  );

  return statuses.filter(
    (s): s is ProjectDiscoveryStatus =>
      s !== null &&
      (s.gates.g1.state !== "pending" ||
        s.gates.g2.state !== "pending" ||
        existsSync(join(process.cwd(), s.docsRoot))),
  );
}

export async function approveDiscoveryGate(
  projectId: string,
  gate: DiscoveryGateId,
  options: {
    source?: string;
    queueWaveAfter?: boolean;
    causationId?: string;
    skipReadinessCheck?: boolean;
  } = {},
): Promise<
  | {
      ok: true;
      status: ProjectDiscoveryStatus;
      wave?: { waveId: string; queuedCount: number };
      waveError?: string;
    }
  | { ok: false; error: string }
> {
  const status = await getProjectDiscoveryStatus(projectId);
  if (!status) return { ok: false, error: "Project not found" };

  const alreadyApproved = status.gates[gate].state === "approved";
  if (alreadyApproved) {
    return { ok: true, status };
  }

  if (!options.skipReadinessCheck) {
    if (gate === "g1" && !status.canApproveG1) {
      return { ok: false, error: "G1 is not ready for approval" };
    }
    if (gate === "g2" && !status.canApproveG2) {
      return { ok: false, error: "G2 is not ready for approval (approve G1 first)" };
    }
  }

  const approvedAt = new Date().toISOString();
  const source = options.source ?? "in-app";
  const content = JSON.stringify({ approved: true, approvedAt, source });

  const existing = await readGateMemory(projectId, gate);
  if (existing) {
    await prisma.memoryEntry.update({
      where: { id: existing.id },
      data: { content },
    });
  } else {
    await prisma.memoryEntry.create({
      data: {
        projectId,
        scope: MemoryScope.WORKSPACE,
        key: `gate:${gate}`,
        content,
      },
    });
  }

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: projectId,
    eventType: "ApprovalGranted",
    payload: {
      projectId,
      gate,
      approvedAt,
      source,
      discoveryGate: true,
    },
    correlationId: projectId,
    causationId: options.causationId,
  });

  await publishRealtime({
    type: "refresh",
    payload: { target: `project:${projectId}` },
  });

  let wave: { waveId: string; queuedCount: number } | undefined;
  let waveError: string | undefined;
  const shouldQueue =
    options.queueWaveAfter ?? (gate === "g2" && source === "telegram");
  if (shouldQueue) {
    try {
      const result = await queueWave(projectId, {
        correlationId: projectId,
        causationId: options.causationId,
        source,
      });
      wave = { waveId: result.waveId, queuedCount: result.queuedCount };
    } catch (err) {
      waveError = err instanceof Error ? err.message : String(err);
    }
  }

  const updated = await getProjectDiscoveryStatus(projectId);
  if (!updated) return { ok: false, error: "Failed to reload discovery status" };

  return { ok: true, status: updated, wave, waveError };
}
