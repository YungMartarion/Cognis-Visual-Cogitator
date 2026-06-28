"use client";

import { useRouter } from "next/navigation";

interface EventsFilterProps {
  initialEventType: string;
  initialAggregateType: string;
}

export function EventsFilter({
  initialEventType,
  initialAggregateType,
}: EventsFilterProps) {
  const router = useRouter();

  return (
    <form
      className="flex flex-wrap gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const params = new URLSearchParams();
        const eventType = String(fd.get("eventType") ?? "");
        const aggregateType = String(fd.get("aggregateType") ?? "");
        if (eventType) params.set("eventType", eventType);
        if (aggregateType) params.set("aggregateType", aggregateType);
        router.push(`/events?${params}`);
      }}
    >
      <input
        name="eventType"
        defaultValue={initialEventType}
        placeholder="Event type (e.g. TaskCompleted)"
        className="rounded border border-border bg-surface px-3 py-2 text-sm"
      />
      <input
        name="aggregateType"
        defaultValue={initialAggregateType}
        placeholder="Aggregate type (e.g. Task)"
        className="rounded border border-border bg-surface px-3 py-2 text-sm"
      />
      <button
        type="submit"
        className="rounded border border-border px-3 py-2 font-mono text-xs text-matrix hover:border-matrix"
      >
        Filter
      </button>
    </form>
  );
}
