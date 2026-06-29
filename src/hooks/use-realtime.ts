"use client";

import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";

let socket: Socket | null = null;

export function getSocket() {
  if (typeof window === "undefined") return null;
  if (!socket) {
    const url = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:3001";
    socket = io(url, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
  }
  return socket;
}

export function useRealtimeRefresh(onRefresh: () => void, room?: string) {
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;

    if (room) s.emit("subscribe", room);

    const onUpdate = () => onRefreshRef.current();
    const onReconnect = () => onRefreshRef.current();

    s.on("update", onUpdate);
    s.on("connect", onReconnect);
    s.io.on("reconnect", onReconnect);

    return () => {
      s.off("update", onUpdate);
      s.off("connect", onReconnect);
      s.io.off("reconnect", onReconnect);
    };
  }, [room]);
}
