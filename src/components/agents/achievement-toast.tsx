"use client";

import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { AchievementTier } from "@/generated/prisma/client";
import { AchievementIcon } from "@/components/agents/achievement-icon";

let socket: Socket | null = null;

function getSocket() {
  if (typeof window === "undefined") return null;
  if (!socket) {
    const url = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:3001";
    socket = io(url, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      reconnection: true,
    });
  }
  return socket;
}

interface AchievementToast {
  id: string;
  title: string;
  icon: string;
  tier: AchievementTier;
  agentId: string;
}

const TIER_TOAST_STYLES: Record<AchievementTier, string> = {
  BRONZE: "border-amber-700/50 text-amber-400",
  SILVER: "border-slate-400/40 text-slate-300",
  GOLD: "border-yellow-500/50 text-yellow-300",
};

export function AchievementToastHost() {
  const [toasts, setToasts] = useState<AchievementToast[]>([]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;

    const onUpdate = (event: { type?: string; payload?: Record<string, unknown> }) => {
      if (event.type !== "achievement" || !event.payload) return;
      const p = event.payload;
      if (typeof p.title !== "string" || typeof p.icon !== "string") return;

      const tier =
        p.tier === "BRONZE" || p.tier === "SILVER" || p.tier === "GOLD"
          ? p.tier
          : "SILVER";

      const toast: AchievementToast = {
        id: `${p.achievementId}-${Date.now()}`,
        title: p.title,
        icon: p.icon,
        tier,
        agentId: String(p.agentId ?? ""),
      };

      setToasts((prev) => [...prev, toast]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, 5000);
    };

    s.on("update", onUpdate);
    return () => {
      s.off("update", onUpdate);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="achievement-toast-host" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`achievement-toast pixel-border border ${TIER_TOAST_STYLES[toast.tier]}`}
        >
          <AchievementIcon icon={toast.icon} tier={toast.tier} />
          <div>
            <p className="font-mono text-[10px] uppercase text-matrix-dim">
              Imperial commendation
            </p>
            <p className="text-sm font-medium text-matrix">{toast.title}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
