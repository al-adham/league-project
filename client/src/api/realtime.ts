import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/store/auth";

/**
 * Opens a WebSocket to the server's /ws push channel (auth via ?token=) while a
 * user is logged in. On any push, invalidates the affected React Query caches so
 * the UI updates in real time. The 30s notification poll remains as a fallback
 * for when the socket is closed.
 */
export function useRealtime() {
  const token = useAuth((s) => s.accessToken);
  const qc = useQueryClient();

  useEffect(() => {
    if (!token) return;
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${window.location.host}/ws?token=${encodeURIComponent(token)}`;

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      return;
    }

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.kind === "notification") {
          // Notifications fire on match/veto/dispute/team changes — refresh any
          // open detail views too, not just the lists.
          for (const key of ["notifications", "matches", "match", "veto", "dispute", "invites", "me"])
            qc.invalidateQueries({ queryKey: [key] });
        }
      } catch {
        /* ignore malformed frames */
      }
    };

    return () => {
      socket.close();
    };
  }, [token, qc]);
}
