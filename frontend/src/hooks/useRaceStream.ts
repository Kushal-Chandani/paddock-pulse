"use client";

import { useEffect, useReducer } from "react";
import { wsUrl } from "@/lib/api";
import { initialStreamState, streamReducer } from "@/lib/stream";
import type { StreamMessage } from "@/lib/types";

/** Subscribes to the backend's /ws/stream and reconnects automatically. */
export function useRaceStream(opts: { hz?: number; truth?: boolean } = {}) {
  const { hz = 10, truth = false } = opts;
  const [state, dispatch] = useReducer(streamReducer, initialStreamState);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      ws = new WebSocket(wsUrl("/ws/stream", { hz, truth }));
      ws.onopen = () => dispatch({ kind: "connected" });
      ws.onmessage = (ev) => {
        try {
          dispatch({ kind: "message", msg: JSON.parse(ev.data) as StreamMessage });
        } catch {
          /* ignore malformed */
        }
      };
      ws.onclose = () => {
        dispatch({ kind: "disconnected" });
        if (!closed) retry = setTimeout(connect, 1500);
      };
      ws.onerror = () => ws?.close();
    };
    connect();
    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      ws?.close();
    };
  }, [hz, truth]);

  return state;
}
