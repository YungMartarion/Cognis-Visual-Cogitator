import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { redis } from "@/lib/redis";

const REALTIME_CHANNEL = "cvw:realtime";

let io: SocketIOServer | null = null;
let httpServer: ReturnType<typeof createServer> | null = null;

export type RealtimeEvent =
  | {
      type: "event";
      payload: {
        eventType: string;
        aggregateType: string;
        aggregateId: string;
        projectId?: string;
      };
    }
  | { type: "board"; payload: { projectId: string; taskId?: string } }
  | { type: "metrics"; payload: { scope: string; id: string } }
  | {
      type: "achievement";
      payload: {
        agentId: string;
        achievementId: string;
        title: string;
        icon: string;
        tier: string;
      };
    }
  | { type: "refresh"; payload: { target: string } };

export function startSocketServer(port = Number(process.env.SOCKET_PORT ?? 3001)) {
  if (io) return io;

  httpServer = createServer();
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    socket.emit("connected", { ok: true });
    socket.on("subscribe", (room: string) => {
      if (typeof room === "string" && room.length < 100) {
        socket.join(room);
      }
    });
  });

  const sub = redis.duplicate();
  sub.subscribe(REALTIME_CHANNEL);
  sub.on("message", (_channel, message) => {
    try {
      const event = JSON.parse(message) as RealtimeEvent;
      io?.emit("update", event);
      if ("payload" in event && event.payload && typeof event.payload === "object") {
        const p = event.payload as Record<string, unknown>;
        if (p.projectId) io?.to(`project:${p.projectId}`).emit("update", event);
        if (p.aggregateId) io?.to(`aggregate:${p.aggregateId}`).emit("update", event);
        if (p.agentId) io?.to(`aggregate:${p.agentId}`).emit("update", event);
      }
    } catch {
      // ignore malformed messages
    }
  });

  httpServer.listen(port, () => {
    console.log(`[socket] listening on :${port}`);
  });

  return io;
}

export async function publishRealtime(event: RealtimeEvent) {
  try {
    await redis.publish(REALTIME_CHANNEL, JSON.stringify(event));
  } catch (err) {
    console.warn("[realtime] publish failed:", err);
  }
}

export function getSocketIO() {
  return io;
}
