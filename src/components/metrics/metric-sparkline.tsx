interface MetricSparklineProps {
  values: number[];
  label?: string;
  width?: number;
  height?: number;
}

export function MetricSparkline({
  values,
  label,
  width = 80,
  height = 24,
}: MetricSparklineProps) {
  if (values.length < 2) {
    return (
      <span className="font-mono text-[10px] text-muted">
        {label ? `${label} · ` : ""}—
      </span>
    );
  }

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const step = width / (values.length - 1);

  const points = values
    .map((v, i) => {
      const x = i * step;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <span className="inline-flex items-center gap-2">
      {label ? (
        <span className="font-mono text-[10px] uppercase text-muted">{label}</span>
      ) : null}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="text-matrix"
        aria-hidden
      >
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          points={points}
        />
      </svg>
    </span>
  );
}
