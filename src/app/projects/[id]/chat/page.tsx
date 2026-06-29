import Link from "next/link";
import { notFound } from "next/navigation";
import { OrchestratorChatPanel } from "@/components/agents/orchestrator-chat-panel";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";
import { listAgentMessages } from "@/lib/agents/chat-queries";
import { getProjectOrchestratorActivity } from "@/lib/orchestration/activity-queries";
import { getProjectOrchestrator } from "@/lib/orchestration/orchestrator-chat";

type PageProps = { params: Promise<{ id: string }> };

export default async function ProjectOrchestratorChatPage({ params }: PageProps) {
  const { id } = await params;

  const resolved = await getProjectOrchestrator(id);
  if (!resolved) notFound();

  const [initialMessages, initialActivity] = await Promise.all([
    listAgentMessages(resolved.orchestrator.id),
    getProjectOrchestratorActivity(id),
  ]);

  return (
    <div className="orchestrator-chat-page space-y-4">
      <RealtimeRefresh room={`project:${id}`} />
      <RealtimeRefresh room={`aggregate:${resolved.orchestrator.id}`} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={`/projects/${id}`}
            className="font-mono text-xs text-matrix-dim hover:text-matrix"
          >
            ← {resolved.project.name}
          </Link>
          <h2 className="mt-2 text-2xl font-semibold text-matrix">
            Orchestrator Chat
          </h2>
          <p className="mt-1 text-sm text-muted">
            Cursor Agent-like workflow · in-app only · no Telegram required
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/projects/${id}#board`}
            className="rounded border border-border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted transition hover:border-matrix/30 hover:text-matrix"
          >
            Board
          </Link>
          <Link
            href={`/projects/${id}#discovery`}
            className="rounded border border-border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted transition hover:border-matrix/30 hover:text-matrix"
          >
            Discovery
          </Link>
        </div>
      </div>

      <OrchestratorChatPanel
        projectId={id}
        projectName={resolved.project.name}
        orchestratorId={resolved.orchestrator.id}
        orchestratorName={resolved.orchestrator.displayName}
        initialMessages={initialMessages}
        initialActivity={initialActivity}
      />
    </div>
  );
}
