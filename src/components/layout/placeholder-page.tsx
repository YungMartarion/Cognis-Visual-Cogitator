interface PlaceholderPageProps {
  title: string;
  description: string;
  phase?: string;
  actions?: { label: string; hint: string }[];
}

export function PlaceholderPage({
  title,
  description,
  phase,
  actions = [],
}: PlaceholderPageProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold text-matrix">{title}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>
        {phase ? (
          <p className="mt-2 font-mono text-xs text-amber">Coming in {phase}</p>
        ) : null}
      </div>

      <div className="pixel-border max-w-2xl rounded bg-panel/70 p-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Scaffold ready
        </p>
        <p className="mt-2 text-sm text-foreground/85">
          Foundation routes and domain models are in place. This view will be
          implemented in the next delivery phase per the blueprint.
        </p>

        {actions.length > 0 ? (
          <ul className="mt-4 space-y-2 font-mono text-xs">
            {actions.map((action) => (
              <li
                key={action.label}
                className="rounded border border-border bg-surface/50 px-3 py-2"
              >
                <span className="text-matrix">{action.label}</span>
                <p className="mt-1 text-muted">{action.hint}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
