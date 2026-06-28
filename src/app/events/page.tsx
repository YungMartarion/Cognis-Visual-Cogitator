import Link from "next/link";
import { queryEvents } from "@/lib/events/store";
import { EventsFilter } from "@/components/events/events-filter";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";

type PageProps = {
  searchParams: Promise<{
    eventType?: string;
    aggregateType?: string;
    cursor?: string;
  }>;
};

export default async function EventsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const result = await queryEvents({
    limit: 30,
    cursor: params.cursor,
    eventType: params.eventType,
    aggregateType: params.aggregateType,
  });

  const buildMoreHref = () => {
    if (!result.nextCursor) return null;
    const q = new URLSearchParams();
    if (params.eventType) q.set("eventType", params.eventType);
    if (params.aggregateType) q.set("aggregateType", params.aggregateType);
    q.set("cursor", result.nextCursor);
    return `/events?${q}`;
  };

  const moreHref = buildMoreHref();

  return (
    <div className="space-y-6">
      <RealtimeRefresh />
      <section>
        <h2 className="text-2xl font-semibold text-matrix">Event Timeline</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Append-only audit log — filter by type or aggregate.
        </p>
      </section>

      <EventsFilter
        initialEventType={params.eventType ?? ""}
        initialAggregateType={params.aggregateType ?? ""}
      />

      {result.events.length === 0 ? (
        <div className="pixel-border rounded bg-panel/70 p-6 text-sm text-muted">
          No events match filters.
        </div>
      ) : (
        <ul className="space-y-2 font-mono text-xs">
          {result.events.map((event) => (
            <li
              key={event.id}
              className="pixel-border rounded bg-panel/60 px-4 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-matrix">{event.eventType}</span>
                <span className="text-muted">
                  {event.createdAt.toLocaleString()}
                </span>
              </div>
              <p className="mt-1 text-muted">
                {event.aggregateType} · seq {event.sequence}
              </p>
              <p className="mt-1 truncate text-muted">{event.aggregateId}</p>
              {Object.keys(event.payload).length > 0 ? (
                <pre className="mt-2 max-h-24 overflow-auto rounded border border-border/50 bg-surface/50 p-2 text-[10px] text-muted">
                  {JSON.stringify(event.payload, null, 2)}
                </pre>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {moreHref ? (
        <Link
          href={moreHref}
          className="inline-block rounded border border-border px-4 py-2 font-mono text-xs text-matrix hover:border-matrix"
        >
          Load more
        </Link>
      ) : null}

      <p className="text-xs text-muted">
        API:{" "}
        <Link href="/api/events" className="text-matrix-dim hover:text-matrix">
          GET /api/events
        </Link>
      </p>
    </div>
  );
}
