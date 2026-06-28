"use client";

import { useRouter } from "next/navigation";

const ARTIFACT_TYPES = [
  "PLAN",
  "SPEC",
  "ADR",
  "CODE_PATCH",
  "COMMIT_REF",
  "PR_REF",
  "TEST_REPORT",
  "REVIEW_NOTE",
  "LOG",
  "SCREENSHOT",
];

interface ArtifactsFilterProps {
  initialQ: string;
  initialType: string;
}

export function ArtifactsFilter({ initialQ, initialType }: ArtifactsFilterProps) {
  const router = useRouter();

  return (
    <form
      className="flex flex-wrap gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const params = new URLSearchParams();
        const q = String(fd.get("q") ?? "");
        const type = String(fd.get("type") ?? "");
        if (q) params.set("q", q);
        if (type) params.set("type", type);
        router.push(`/artifacts?${params}`);
      }}
    >
      <input
        name="q"
        defaultValue={initialQ}
        placeholder="Search title or content…"
        className="rounded border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-matrix"
      />
      <select
        name="type"
        defaultValue={initialType}
        className="rounded border border-border bg-surface px-3 py-2 text-sm"
      >
        <option value="">All types</option>
        {ARTIFACT_TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="rounded border border-border px-3 py-2 font-mono text-xs text-matrix hover:border-matrix"
      >
        Filter
      </button>
    </form>
  );
}
