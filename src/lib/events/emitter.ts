import { appendEvent } from "@/lib/events/store";
import { enqueueProjection } from "@/lib/orchestration/queue";
import type { ProjectionJobData } from "@/lib/orchestration/queue";

export async function projectEventToQueues(event: {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
}) {
  const job: ProjectionJobData = {
    eventId: event.id,
    eventType: event.eventType,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
  };
  await enqueueProjection(job);
}

export async function emitSystemEvent(
  input: Parameters<typeof appendEvent>[0],
) {
  const event = await appendEvent(input);
  await projectEventToQueues(event);
  return event;
}
