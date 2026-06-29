import Link from "next/link";
import { ApprovalActions } from "@/components/approvals/approval-actions";
import { DiscoveryApprovalsPanel } from "@/components/discovery/discovery-approvals-panel";
import { listApprovals } from "@/lib/approvals/service";
import { ApprovalStatus } from "@/generated/prisma/client";

export default async function ApprovalsPage() {
  let approvals: Awaited<ReturnType<typeof listApprovals>> = [];
  let dbReady = true;

  try {
    approvals = await listApprovals();
  } catch {
    dbReady = false;
  }

  const pending = approvals.filter((a) => a.status === ApprovalStatus.PENDING);
  const resolved = approvals.filter((a) => a.status !== ApprovalStatus.PENDING);

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-2xl font-semibold text-matrix">Approvals</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Manual gate before orchestration waves launch. Approve or reject
          pending plans from here.
        </p>
      </section>

      {!dbReady ? (
        <div className="pixel-border rounded border-amber/40 bg-panel/80 p-4 text-sm text-amber">
          Database not connected. Run{" "}
          <code className="font-mono text-matrix">npm run setup</code>.
        </div>
      ) : null}

      <DiscoveryApprovalsPanel />

      <div className="pixel-border rounded bg-panel/70 p-5">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          Pending ({pending.length})
        </h3>
        {pending.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            No pending approvals. Plan a project and request approval from its
            detail page.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {pending.map((approval) => (
              <li
                key={approval.id}
                className="flex items-start justify-between gap-4 rounded border border-amber/30 bg-surface/60 px-4 py-3"
              >
                <div>
                  <p className="font-medium">{approval.title}</p>
                  <Link
                    href={`/projects/${approval.projectId}`}
                    className="mt-1 block text-xs text-matrix-dim hover:text-matrix"
                  >
                    {approval.project.name}
                  </Link>
                  {approval.description ? (
                    <p className="mt-2 text-xs text-muted">
                      {approval.description}
                    </p>
                  ) : null}
                </div>
                <ApprovalActions id={approval.id} status={approval.status} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {resolved.length > 0 ? (
        <div className="pixel-border rounded bg-panel/70 p-5">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-muted">
            History
          </h3>
          <ul className="mt-4 space-y-2">
            {resolved.slice(0, 10).map((approval) => (
              <li
                key={approval.id}
                className="flex items-center justify-between gap-4 rounded border border-border bg-surface/40 px-3 py-2 text-sm"
              >
                <span>{approval.title}</span>
                <span className="font-mono text-[10px] uppercase text-muted">
                  {approval.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
