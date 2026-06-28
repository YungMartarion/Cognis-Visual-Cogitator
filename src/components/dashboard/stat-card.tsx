interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "live" | "warn";
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: StatCardProps) {
  const toneClass =
    tone === "live"
      ? "text-matrix"
      : tone === "warn"
        ? "text-amber"
        : "text-foreground";

  return (
    <div className="pixel-border rounded bg-panel/80 p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
        {label}
      </p>
      <p className={`mt-2 text-2xl font-semibold ${toneClass}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
