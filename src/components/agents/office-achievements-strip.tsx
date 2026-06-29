"use client";

import { useEffect, useState } from "react";
import { fetchJson } from "@/lib/fetch-json";
import {
  AgentAchievementsPanel,
  type AchievementBadgeItem,
} from "@/components/agents/agent-achievements-panel";

interface OfficeAchievementsStripProps {
  agentId: string;
}

interface AchievementsResponse {
  catalog: AchievementBadgeItem[];
  stats: { total: number; unlocked: number };
}

export function OfficeAchievementsStrip({ agentId }: OfficeAchievementsStripProps) {
  const [data, setData] = useState<AchievementsResponse | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchJson<AchievementsResponse>(`/api/agents/${agentId}/achievements`)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });

    return () => {
      cancelled = true;
    };
  }, [agentId]);

  if (!data) return null;

  const unlocked = data.catalog.filter((a) => a.unlocked);

  return (
    <div className="mt-4">
      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
        Commendations
      </p>
      <div className="mt-2">
        <AgentAchievementsPanel
          achievements={unlocked.length > 0 ? unlocked : data.catalog.slice(0, 4)}
          stats={data.stats}
          compact
        />
      </div>
    </div>
  );
}
