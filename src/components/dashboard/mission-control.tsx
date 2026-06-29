import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getRecentEvents } from "@/lib/events/store";
import {
  computeProjectMetrics,
  getGlobalApprovalLatencyMs,
  getBottleneckHint,
} from "@/lib/metrics/compute";
import { getExecutorStatusSummary } from "@/lib/orchestration/executor-status";
import { getAgentsWithRecentChat } from "@/lib/agents/chat-queries";
import { StatCard } from "@/components/dashboard/stat-card";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";
import { MissionControlLive } from "@/components/dashboard/mission-control-live";
import { DiscoveryStrip } from "@/components/discovery/discovery-strip";
import { SystemHaltControls } from "@/components/system/system-halt-controls";

async function getDashboardData() {
  const [
    projectCount,
    agentCount,
    taskCount,
    pendingApprovals,
    blockedTasks,
    runningAgents,
    events,
  ] = await Promise.all([
    prisma.project.count(),
    prisma.agent.count(),
    prisma.task.count(),
    prisma.approvalRequest.count({ where: { status: "PENDING" } }),
    prisma.task.count({ where: { lifecycle: "BLOCKED" } }),
    prisma.agent.count({ where: { status: { in: ["RUNNING", "ASSIGNED"] } } }),
    getRecentEvents(8),
  ]);

  const [projects, recentApprovals, activeProjects] = await Promise.all([
    prisma.project.findMany({
      orderBy: { updatedAt: "desc" },
      take: 5,
      include: { _count: { select: { tasks: true, agents: true } } },
    }),
    prisma.approvalRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { project: { select: { id: true, name: true } } },
    }),
    prisma.project.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true },
      take: 3,
    }),
  ]);

  const parallelismData = await Promise.all(
    activeProjects.map(async (p) => ({
      name: p.name,
      metrics: await computeProjectMetrics(p.id),
    })),
  );

  const avgParallelism =
    parallelismData.length > 0
      ? parallelismData.reduce((s, p) => s + p.metrics.parallelismEfficiency, 0) /
        parallelismData.length
      : 0;

  const [approvalLatencyMs, bottleneck, executor, recentChats] = await Promise.all([
    getGlobalApprovalLatencyMs(),
    getBottleneckHint(),
    getExecutorStatusSummary(),
    getAgentsWithRecentChat(undefined, 5),
  ]);

  return {
    projectCount,
    agentCount,
    taskCount,
    pendingApprovals,
    blockedTasks,
    runningAgents,
    events,
    projects,
    recentApprovals,
    parallelismHint: Math.round(avgParallelism * 100),
    approvalLatencyMs,
    bottleneck,
    executor,
    recentChats,
  };
}

export async function MissionControlDashboard() {
  let data;
  let dbReady = true;

  try {
    data = await getDashboardData();
  } catch {
    dbReady = false;
    data = {
      projectCount: 0,
      agentCount: 0,
      taskCount: 0,
      pendingApprovals: 0,
      blockedTasks: 0,
      runningAgents: 0,
      events: [],
      projects: [],
      recentApprovals: [],
      parallelismHint: 0,
      approvalLatencyMs: null,
      bottleneck: null,
      executor: null,
      recentChats: [],
    };
  }

  return (
    <div className="space-y-6">
      <RealtimeRefresh />
      <MissionControlLive />
      <SystemHaltControls />
      <DiscoveryStrip />

      <section>
        <h2 className="text-2xl font-semibold text-matrix">Mission Control</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Global orchestration dashboard — project status, queue health,
          approvals, and live event stream.
        </p>
      </section>

      {!dbReady ? (
        <div className="pixel-border rounded border-amber/40 bg-panel/80 p-4 text-sm text-amber">
          Database not connected. Run{" "}
          <code className="font-mono text-matrix">npm run setup</code> after
          starting Docker.
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Projects" value={data.projectCount} tone="live" />
        <StatCard label="Agents" value={data.agentCount} />
        <StatCard label="Tasks" value={data.taskCount} />
        <StatCard
          label="Pending Approvals"
          value={data.pendingApprovals}
          tone={data.pendingApprovals > 0 ? "warn" : "default"}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Blocked Tasks"
          value={data.blockedTasks}
          tone={data.blockedTasks > 0 ? "warn" : "default"}
        />
        <StatCard label="Running Agents" value={data.runningAgents} tone="live" />
        <StatCard
          label="Parallelism"
          value={`${data.parallelismHint}%`}
          hint="Active project efficiency hint"
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Approval Latency"
          value={
            data.approvalLatencyMs != null
              ? `${Math.round(data.approvalLatencyMs / 1000)}s`
              : "—"
          }
          hint="Avg time from request to grant"
        />
        <StatCard
          label="Bottleneck"
          value={data.bottleneck ? data.bottleneck.displayName : "—"}
          hint={
            data.bottleneck
              ? `${data.bottleneck.count} active tasks · ${data.bottleneck.projectName}`
              : "No congestion detected"
          }
          tone={data.bottleneck ? "warn" : "default"}
        />
      </section>

      {data.executor ? (
        <section className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Agent Execution
          </h3>
          <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs">
            <span
              className={
                data.executor.configured ? "text-matrix" : "text-amber"
              }
            >
              {data.executor.configured
                ? "● Cursor SDK configured"
                : "○ Simulated executor (set CURSOR_API_KEY)"}
            </span>
            <span className="text-muted">
              {data.executor.runtime} · {data.executor.model}
            </span>
            {data.executor.lastRun ? (
              <span className="text-muted">
                Last run: {data.executor.lastRun.agentName} via{" "}
                {data.executor.lastRun.source === "cursor-sdk"
                  ? "Cursor SDK"
                  : "local stub"}
              </span>
            ) : (
              <span className="text-muted">No completed runs yet</span>
            )}
            <Link
              href="/settings"
              className="text-matrix-dim hover:text-matrix"
            >
              Settings →
            </Link>
          </div>
        </section>
      ) : null}

      {data.recentChats.length > 0 ? (
        <section className="pixel-border rounded bg-panel/70 p-4">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
              Agent Chats · Чаты
            </h3>
            <Link href="/agents" className="text-xs text-matrix-dim hover:text-matrix">
              Agents →
            </Link>
          </div>
          <ul className="space-y-2">
            {data.recentChats.map((a) => (
              <li key={a.id}>
                <Link
                  href={
                    a.role === "ORCHESTRATOR"
                      ? `/projects/${a.project.id}/chat`
                      : `/agents/${a.id}`
                  }
                  className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm hover:border-matrix/40"
                >
                  <span>
                    <span className="text-matrix">{a.displayName}</span>
                    <span className="ml-2 font-mono text-[10px] uppercase text-muted">
                      {a.role === "ORCHESTRATOR" ? "orchestrator" : a.status}
                    </span>
                  </span>
                  <span className="max-w-[40%] truncate font-mono text-[10px] text-muted">
                    {a.lastMessage.content.slice(0, 60)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="pixel-border rounded bg-panel/70 p-4">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
              Recent Projects
            </h3>
            <Link
              href="/projects"
              className="text-xs text-matrix-dim hover:text-matrix"
            >
              View all →
            </Link>
          </div>
          {data.projects.length === 0 ? (
            <p className="text-sm text-muted">
              No projects yet. Create one from the Projects page.
            </p>
          ) : (
            <ul className="space-y-3">
              {data.projects.map((project) => (
                <li
                  key={project.id}
                  className="rounded border border-border bg-surface/60 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/projects/${project.id}#board`}
                      className="font-medium hover:text-matrix"
                    >
                      {project.name}
                    </Link>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/projects/${project.id}/chat`}
                        className="font-mono text-[9px] uppercase text-matrix-dim hover:text-matrix"
                      >
                        Chat
                      </Link>
                      <Link
                        href={`/projects/${project.id}#board`}
                        className="font-mono text-[9px] uppercase text-matrix-dim hover:text-matrix"
                      >
                        Board
                      </Link>
                      <span className="font-mono text-[10px] uppercase text-muted">
                        {project.status}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {project._count.agents} agents · {project._count.tasks}{" "}
                    tasks
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="pixel-border rounded bg-panel/70 p-4">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
              Pending Approvals
            </h3>
            <Link
              href="/approvals"
              className="text-xs text-matrix-dim hover:text-matrix"
            >
              Review →
            </Link>
          </div>
          {data.recentApprovals.length === 0 ? (
            <p className="text-sm text-muted">No pending approvals.</p>
          ) : (
            <ul className="space-y-2">
              {data.recentApprovals.map((a) => (
                <li
                  key={a.id}
                  className="rounded border border-amber/30 bg-surface/50 px-3 py-2 text-sm"
                >
                  <Link href="/approvals" className="hover:text-matrix">
                    {a.title}
                  </Link>
                  <p className="text-xs text-muted">{a.project.name}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="pixel-border rounded bg-panel/70 p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Event Stream
          </h3>
          <Link
            href="/events"
            className="text-xs text-matrix-dim hover:text-matrix"
          >
            Audit log →
          </Link>
        </div>
        {data.events.length === 0 ? (
          <p className="text-sm text-muted">
            No events yet. Events appear when projects and orchestration
            actions run.
          </p>
        ) : (
          <ul className="space-y-2 font-mono text-xs">
            {data.events.map((event) => (
              <li
                key={event.id}
                className="rounded border border-border/70 bg-surface/50 px-3 py-2"
              >
                <span className="text-matrix">{event.eventType}</span>
                <span className="text-muted"> · {event.aggregateType}</span>
                <p className="mt-1 truncate text-muted">
                  {event.aggregateId}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
