import type { Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { verifyAccessToken } from "./util/tokens.js";

// userId -> set of sockets
const clients = new Map<number, Set<WebSocket>>();

/** Attach a WS server at /ws. Auth via ?token=<access token>. */
export function attachWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (socket, req) => {
    let userId: number;
    try {
      const url = new URL(req.url ?? "", "http://localhost");
      const token = url.searchParams.get("token") ?? "";
      userId = verifyAccessToken(token).sub;
    } catch {
      socket.close(4001, "unauthorized");
      return;
    }

    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId)!.add(socket);

    socket.on("close", () => {
      clients.get(userId)?.delete(socket);
      if (clients.get(userId)?.size === 0) clients.delete(userId);
    });
  });

  return wss;
}

/** Push a JSON message to all live sockets for a user (no-op if offline). */
export function broadcastToUser(userId: number, message: unknown) {
  const sockets = clients.get(userId);
  if (!sockets) return;
  const data = JSON.stringify(message);
  for (const s of sockets) {
    if (s.readyState === WebSocket.OPEN) s.send(data);
  }
}
