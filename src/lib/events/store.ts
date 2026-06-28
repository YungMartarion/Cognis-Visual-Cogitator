import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { AppendEventInput, DomainEvent } from "./types";

export async function appendEvent(input: AppendEventInput): Promise<DomainEvent> {
  const last = await prisma.event.findFirst({
    where: {
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
    },
    orderBy: { sequence: "desc" },
    select: { sequence: true },
  });

  const sequence = (last?.sequence ?? 0) + 1;

  const event = await prisma.event.create({
    data: {
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      eventType: input.eventType,
      sequence,
      payload: input.payload as Prisma.InputJsonValue,
      causationId: input.causationId,
      correlationId: input.correlationId,
    },
  });

  return {
    ...event,
    payload: event.payload as Record<string, unknown>,
  };
}

export async function getEventsForAggregate(
  aggregateType: string,
  aggregateId: string,
): Promise<DomainEvent[]> {
  const events = await prisma.event.findMany({
    where: { aggregateType, aggregateId },
    orderBy: { sequence: "asc" },
  });

  return events.map((e) => ({
    ...e,
    payload: e.payload as Record<string, unknown>,
  }));
}

export async function getRecentEvents(limit = 50): Promise<DomainEvent[]> {
  const events = await prisma.event.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return events.map((e) => ({
    ...e,
    payload: e.payload as Record<string, unknown>,
  }));
}

export interface EventQueryFilters {
  eventType?: string;
  aggregateType?: string;
  aggregateId?: string;
  cursor?: string;
  limit?: number;
}

export async function queryEvents(filters: EventQueryFilters = {}) {
  const limit = Math.min(filters.limit ?? 50, 200);
  const where = {
    eventType: filters.eventType,
    aggregateType: filters.aggregateType,
    aggregateId: filters.aggregateId,
  };

  const events = await prisma.event.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    ...(filters.cursor
      ? { cursor: { id: filters.cursor }, skip: 1 }
      : {}),
  });

  const hasMore = events.length > limit;
  const page = hasMore ? events.slice(0, limit) : events;
  const nextCursor = hasMore ? page[page.length - 1]?.id : null;

  return {
    events: page.map((e) => ({
      ...e,
      payload: e.payload as Record<string, unknown>,
    })),
    nextCursor,
    hasMore,
  };
}
