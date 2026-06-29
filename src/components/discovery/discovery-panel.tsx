"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { DiscoveryResponse, DiscoveryDocument, ProjectDiscoveryStatus } from "@/lib/api/types";
import { DiscoveryGateBadge } from "@/components/discovery/discovery-gate-badge";
import { DiscoveryGateActions } from "@/components/discovery/discovery-gate-actions";
import {
  canShowQueueWave,
  DiscoveryQueueWave,
} from "@/components/discovery/discovery-queue-wave";

interface DiscoveryPanelProps {
  projectId: string;
  initialStatus?: ProjectDiscoveryStatus | null;
}

async function copyPath(path: string) {
  try {
    await navigator.clipboard.writeText(path);
    return true;
  } catch {
    return false;
  }
}

function DocRow({ doc }: { doc: DiscoveryDocument }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyPath(doc.relativePath);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <li className="discovery-doc-row">
      <div className="discovery-doc-meta">
        <span className="discovery-doc-title">{doc.title}</span>
        <span className="font-mono text-[9px] text-muted">{doc.relativePath}</span>
      </div>
      <div className="discovery-doc-actions">
        {doc.existsOnDisk ? (
          <span className="discovery-doc-badge discovery-doc-on-disk">on disk</span>
        ) : (
          <span className="discovery-doc-badge discovery-doc-missing">missing</span>
        )}
        {doc.artifactId ? (
          <Link
            href={`/artifacts/${doc.artifactId}`}
            className="discovery-doc-link"
          >
            Artifact
          </Link>
        ) : null}
        <button type="button" onClick={() => void handleCopy()} className="discovery-doc-link">
          {copied ? "Copied" : "Copy path"}
        </button>
      </div>
    </li>
  );
}

export function DiscoveryPanel({ projectId, initialStatus }: DiscoveryPanelProps) {
  const router = useRouter();
  const [status, setStatus] = useState<ProjectDiscoveryStatus | null>(initialStatus ?? null);
  const [loading, setLoading] = useState(!initialStatus);

  const load = useCallback(async () => {
    try {
      const data = await fetchJson<DiscoveryResponse>(
        `/api/projects/${projectId}/discovery`,
      );
      setStatus(data.discovery);
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useRealtimeRefresh(() => {
    router.refresh();
    void load();
  }, `project:${projectId}`);

  useEffect(() => {
    if (!initialStatus) void load();
  }, [initialStatus, load]);

  if (loading) {
    return (
      <section className="pixel-border rounded bg-panel/70 p-4">
        <p className="font-mono text-xs text-muted">Loading discovery status…</p>
      </section>
    );
  }

  if (!status) return null;

  const hasDiscoveryContent =
    status.gates.g1.documents.some((d) => d.existsOnDisk) ||
    status.gates.g2.documents.some((d) => d.existsOnDisk);

  if (!hasDiscoveryContent) return null;

  return (
    <section className="pixel-border rounded bg-panel/70 p-4 discovery-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Discovery Phase · Фаза discovery
          </h3>
          <p className="mt-1 font-mono text-[10px] uppercase text-muted">
            Phase: {status.phase} · {status.docsRoot}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <DiscoveryGateActions
            projectId={projectId}
            canApproveG1={status.canApproveG1}
            canApproveG2={status.canApproveG2}
            onSuccess={setStatus}
          />
          {canShowQueueWave(status.gates) &&
          !status.canApproveG1 &&
          !status.canApproveG2 ? (
            <DiscoveryQueueWave projectId={projectId} />
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <DiscoveryGateBadge
          gateId="g1"
          labelEn={status.gates.g1.labelEn}
          labelRu={status.gates.g1.labelRu}
          state={status.gates.g1.state}
        />
        <DiscoveryGateBadge
          gateId="g2"
          labelEn={status.gates.g2.labelEn}
          labelRu={status.gates.g2.labelRu}
          state={status.gates.g2.state}
        />
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <p className="font-mono text-[10px] uppercase text-muted">G1 documents</p>
          <ul className="mt-2 space-y-2">
            {status.gates.g1.documents.map((doc) => (
              <DocRow key={doc.id} doc={doc} />
            ))}
          </ul>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase text-muted">G2 documents</p>
          <ul className="mt-2 space-y-2">
            {status.gates.g2.documents.map((doc) => (
              <DocRow key={doc.id} doc={doc} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
