"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchJson } from "@/lib/fetch-json";
import type { OfficeCommsResponse, SimCommsMessage } from "@/lib/api/types";
import { getSocket } from "@/hooks/use-realtime";

export const MAX_FLOOR_COMMS = 100;

function mergeMessages(
  prev: SimCommsMessage[],
  incoming: SimCommsMessage[],
  seen: Set<string>,
): SimCommsMessage[] {
  const merged = [...prev];
  for (const msg of incoming) {
    if (seen.has(msg.id)) continue;
    seen.add(msg.id);
    merged.push(msg);
  }
  return merged.length > MAX_FLOOR_COMMS
    ? merged.slice(-MAX_FLOOR_COMMS)
    : merged;
}

export function useFloorComms(projectId: string | undefined, refreshKey?: string) {
  const [messages, setMessages] = useState<SimCommsMessage[]>([]);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(false);

  const seenRef = useRef(new Set<string>());
  const bufferRef = useRef<SimCommsMessage[]>([]);
  const pausedRef = useRef(false);
  const lastAtRef = useRef<number>(0);

  pausedRef.current = paused;

  const applyIncoming = useCallback((incoming: SimCommsMessage[]) => {
    if (incoming.length === 0) return;

    if (pausedRef.current) {
      for (const msg of incoming) {
        if (seenRef.current.has(msg.id)) continue;
        bufferRef.current.push(msg);
      }
      return;
    }

    setMessages((prev) => mergeMessages(prev, incoming, seenRef.current));
    const latest = incoming[incoming.length - 1];
    if (latest) lastAtRef.current = Math.max(lastAtRef.current, latest.at);
  }, []);

  const loadInitial = useCallback(async () => {
    if (!projectId) {
      seenRef.current.clear();
      bufferRef.current = [];
      setMessages([]);
      return;
    }

    setLoading(true);
    try {
      const data = await fetchJson<OfficeCommsResponse>(
        `/api/office/comms?projectId=${projectId}&limit=${MAX_FLOOR_COMMS}`,
      );
      seenRef.current = new Set(data.messages.map((m) => m.id));
      lastAtRef.current = data.messages.at(-1)?.at ?? 0;
      setMessages(data.messages);
      bufferRef.current = [];
    } catch {
      // keep prior feed on transient errors
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const pollNew = useCallback(async () => {
    if (!projectId) return;

    const after =
      lastAtRef.current > 0
        ? new Date(lastAtRef.current).toISOString()
        : undefined;

    const url = after
      ? `/api/office/comms?projectId=${projectId}&limit=50&after=${encodeURIComponent(after)}`
      : `/api/office/comms?projectId=${projectId}&limit=${MAX_FLOOR_COMMS}`;

    try {
      const data = await fetchJson<OfficeCommsResponse>(url);
      applyIncoming(data.messages);
    } catch {
      // ignore
    }
  }, [projectId, applyIncoming]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!refreshKey || !projectId) return;
    void pollNew();
  }, [refreshKey, projectId, pollNew]);

  useEffect(() => {
    const s = getSocket();
    if (!s || !projectId) return;

    s.emit("subscribe", `project:${projectId}`);

    const onUpdate = () => {
      void pollNew();
    };

    s.on("update", onUpdate);
    return () => {
      s.off("update", onUpdate);
    };
  }, [projectId, pollNew]);

  const clear = useCallback(() => {
    seenRef.current.clear();
    bufferRef.current = [];
    lastAtRef.current = 0;
    setMessages([]);
  }, []);

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      if (prev && !next && bufferRef.current.length > 0) {
        const buffered = bufferRef.current;
        bufferRef.current = [];
        setMessages((m) => mergeMessages(m, buffered, seenRef.current));
        const latest = buffered[buffered.length - 1];
        if (latest) lastAtRef.current = Math.max(lastAtRef.current, latest.at);
      }
      return next;
    });
  }, []);

  return {
    messages,
    paused,
    loading,
    clear,
    togglePause,
    refresh: pollNew,
  };
}
