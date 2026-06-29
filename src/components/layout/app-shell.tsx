import Link from "next/link";
import { NAV_ITEMS } from "@/lib/constants";
import { AchievementToastHost } from "@/components/agents/achievement-toast";
import { ServoSkull } from "@/components/layout/servo-skull";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="scanlines flex min-h-screen">
      <aside className="pixel-border flex w-64 shrink-0 flex-col border-r border-border bg-surface/90 backdrop-blur-sm">
        <div className="border-b border-border px-5 py-4">
          <div className="flex items-start gap-3">
            <ServoSkull size="sm" className="mt-0.5" />
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted">
                Agent control plane
              </p>
              <h1 className="mt-1 text-lg font-semibold text-matrix">
                Cognis Visual Cogitator
              </h1>
            </div>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-3">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex items-center gap-3 rounded px-3 py-2 text-sm text-foreground/85 transition hover:bg-panel hover:text-matrix"
            >
              <span className="font-mono text-matrix-dim group-hover:text-matrix">
                {item.icon}
              </span>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="border-t border-border p-4 font-mono text-xs text-muted">
          <p className="status-pulse text-matrix">● SYSTEM ONLINE</p>
          <p className="mt-1">Phases 3–5 · Operator UI</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-border bg-surface/70 px-6 py-4 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <ServoSkull size="md" />
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted">
                  Operator Console
                </p>
                <p className="text-sm text-foreground/80">
                  Orchestrate fixed-role agents with approval gates
                </p>
              </div>
            </div>
            <Link
              href="/login"
              className="rounded border border-border px-3 py-1.5 font-mono text-xs text-matrix transition hover:border-matrix hover:bg-panel"
            >
              Sign in
            </Link>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-6">{children}</main>
        <AchievementToastHost />
      </div>
    </div>
  );
}
