import Link from "next/link";
import { notFound } from "next/navigation";
import { getAgentDetail } from "@/lib/agents/queries";
import { getAgentMetricTrend, getLatestAgentMetrics } from "@/lib/metrics/compute";
import { KanbanBoard } from "@/components/boards/kanban-board";
import { AgentStatusBadge } from "@/components/agents/agent-status-badge";
import { StatCard } from "@/components/dashboard/stat-card";
import { MetricSparkline } from "@/components/metrics/metric-sparkline";
import { listAgentMessages } from "@/lib/agents/chat-queries";
import { AgentChatPanel } from "@/components/agents/agent-chat-panel";
import { AgentAchievementsPanel } from "@/components/agents/agent-achievements-panel";
import { getAgentAchievements } from "@/lib/achievements/queries";
import { evaluateAndUnlockAchievements } from "@/lib/achievements/service";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";
import { AGENT_ROLE_LABELS } from "@/lib/constants";
import { MemoryScope } from "@/generated/prisma/client";

type PageProps = { params: Promise<{ id: string }> };

function formatMs(ms: number | null) {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

export default async function AgentDetailPage({ params }: PageProps) {
  const { id } = await params;
  const agent = await getAgentDetail(id);
  if (!agent) notFound();

  const metrics = await getLatestAgentMetrics(id);
  const throughputTrend = await getAgentMetricTrend(id);
  const initialMessages = await listAgentMessages(id);
  await evaluateAndUnlockAchievements(id);
  const achievements = await getAgentAchievements(id);
  const workspaceMemories = agent.memories.filter((m) => m.scope === MemoryScope.AGENT);
  const runMemories = agent.memories.filter((m) => m.scope === MemoryScope.RUN);

  return (
    <div className="space-y-6">
      <RealtimeRefresh room={`aggregate:${id}`} />

      <div>
        <Link
          href="/agents"
          className="font-mono text-xs text-matrix-dim hover:text-matrix"
        >
          ← Agents
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-semibold text-matrix">
            {agent.displayName}
          </h2>
          <AgentStatusBadge status={agent.status} />
        </div>
        <p className="mt-1 text-sm text-muted">
          {AGENT_ROLE_LABELS[agent.role]} ·{" "}
          <Link href={`/projects/${agent.project.id}`} className="hover:text-matrix">
            {agent.project.name}
          </Link>
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Throughput" value={metrics.throughput} tone="live" />
        <StatCard
          label="Cycle Time"
          value={formatMs(metrics.cycleTimeMs)}
          hint="Avg run duration"
        />
        <StatCard
          label="Fail Rate"
          value={`${Math.round(metrics.failRate * 100)}%`}
          tone={metrics.failRate > 0 ? "warn" : "default"}
        />
        <StatCard
          label="Review Pass"
          value={`${Math.round(metrics.reviewPassRate * 100)}%`}
        />
      </section>

      {throughputTrend.length > 1 ? (
        <div className="pixel-border rounded bg-panel/70 px-4 py-3">
          <MetricSparkline
            values={throughputTrend.map((t) => t.throughput)}
            label="Throughput trend"
            width={160}
            height={32}
          />
        </div>
      ) : null}

      <section className="pixel-border rounded bg-panel/70 p-4">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          Imperial Commendations
        </h3>
        <div className="mt-4">
          <AgentAchievementsPanel
            achievements={achievements.catalog}
            stats={achievements.stats}
          />
        </div>
      </section>

      <section className="pixel-border rounded bg-panel/70 p-4">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          Board
        </h3>
        <div className="mt-4">
          <KanbanBoard columns={agent.boardByColumn} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Execution Timeline
          </h3>
          {agent.runs.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No runs yet.</p>
          ) : (
            <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto font-mono text-xs">
              {agent.runs.map((run) => (
                <li
                  key={run.id}
                  className="rounded border border-border bg-surface/50 px-3 py-2"
                >
                  <div className="flex justify-between gap-2">
                    <span className="text-matrix">{run.status}</span>
                    <span className="text-muted">
                      {run.startedAt?.toISOString().slice(0, 19) ?? "—"}
                    </span>
                  </div>
                  {run.task ? (
                    <p className="mt-1 text-foreground">{run.task.title}</p>
                  ) : null}
                  {run.log ? (
                    <p className="mt-1 truncate text-muted">{run.log}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Memory
          </h3>
          <div className="mt-3 space-y-4">
            <div>
              <p className="font-mono text-[10px] uppercase text-muted">Agent scope</p>
              {workspaceMemories.length === 0 ? (
                <p className="mt-1 text-sm text-muted">No agent memory entries.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm">
                  {workspaceMemories.map((m) => (
                    <li key={m.id} className="rounded border border-border px-2 py-1">
                      <span className="font-mono text-[10px] text-matrix-dim">{m.key}</span>
                      <p className="mt-1 text-muted">{m.content.slice(0, 200)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-muted">Run scope</p>
              {runMemories.length === 0 ? (
                <p className="mt-1 text-sm text-muted">No run context.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm">
                  {runMemories.map((m) => (
                    <li key={m.id} className="rounded border border-border px-2 py-1">
                      <span className="font-mono text-[10px] text-matrix-dim">{m.key}</span>
                      <p className="mt-1 text-muted">{m.content.slice(0, 200)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>

      <section className="pixel-border rounded bg-panel/70 p-4">
        {agent.role === "ORCHESTRATOR" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
                  Orchestrator Chat
                </h3>
                <p className="mt-1 text-sm text-muted">
                  Full agent workflow (bridge-first) lives on the dedicated chat screen.
                </p>
              </div>
              <Link
                href={`/projects/${agent.project.id}/chat`}
                className="rounded border border-matrix/40 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-matrix transition hover:border-matrix hover:bg-matrix/10"
              >
                Open in Chat →
              </Link>
            </div>
            <p className="font-mono text-xs text-muted">
              {initialMessages.length} messages in thread ·{" "}
              <Link
                href={`/projects/${agent.project.id}/chat`}
                className="text-matrix-dim hover:text-matrix"
              >
                Continue in Orchestrator Chat
              </Link>
            </p>
          </div>
        ) : (
          <AgentChatPanel
            agentId={agent.id}
            agentName={agent.displayName}
            agentRole={agent.role}
            projectId={agent.project.id}
            initialMessages={initialMessages}
          />
        )}
      </section>

      <section className="pixel-border rounded bg-panel/70 p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Artifacts
          </h3>
          <Link href={`/artifacts?agentId=${agent.id}`} className="text-xs text-matrix-dim hover:text-matrix">
            View all →
          </Link>
        </div>
        {agent.artifacts.length === 0 ? (
          <p className="text-sm text-muted">No artifacts produced yet.</p>
        ) : (
          <ul className="space-y-2">
            {agent.artifacts.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/artifacts/${a.id}`}
                  className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm hover:border-matrix/40"
                >
                  <span>{a.title}</span>
                  <span className="font-mono text-[10px] uppercase text-muted">
                    {a.type}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
