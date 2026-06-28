import Link from "next/link";
import { listAgents } from "@/lib/agents/queries";
import { AgentStatusBadge } from "@/components/agents/agent-status-badge";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";
import { AGENT_ROLE_LABELS } from "@/lib/constants";

export default async function AgentsPage() {
  const agents = await listAgents();

  return (
    <div className="space-y-6">
      <RealtimeRefresh />
      <section>
        <h2 className="text-2xl font-semibold text-matrix">Agent Directory</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Fixed-role agents across all projects — status, task load, and drill-down
          to boards, logs, memory, and metrics.
        </p>
      </section>

      {agents.length === 0 ? (
        <div className="pixel-border rounded bg-panel/70 p-6 text-sm text-muted">
          No agents yet. Create a project to seed the fixed-role roster.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {agents.map((agent) => (
            <Link
              key={agent.id}
              href={`/agents/${agent.id}`}
              className="pixel-border group rounded bg-panel/70 p-4 transition hover:border-matrix/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium group-hover:text-matrix">
                    {agent.displayName}
                  </p>
                  <p className="font-mono text-[10px] uppercase text-muted">
                    {AGENT_ROLE_LABELS[agent.role]}
                  </p>
                </div>
                <AgentStatusBadge status={agent.status} />
              </div>
              <p className="mt-2 text-xs text-muted">{agent.project.name}</p>
              <p className="mt-1 font-mono text-[10px] text-muted">
                {agent._count.ownedTasks} tasks · {agent._count.runs} runs ·{" "}
                {agent._count.artifacts} artifacts
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
