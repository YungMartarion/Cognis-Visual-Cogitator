"use client";

import { useRouter } from "next/navigation";
import { useRealtimeRefresh } from "@/hooks/use-realtime";

interface RealtimeRefreshProps {
  room?: string;
}

export function RealtimeRefresh({ room }: RealtimeRefreshProps) {
  const router = useRouter();
  useRealtimeRefresh(() => router.refresh(), room);
  return null;
}
