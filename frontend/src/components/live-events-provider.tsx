'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { EVENTS_URL } from '@/lib/api';
import type { LiveEvent } from '@/lib/types';

type Listener = (event: LiveEvent) => void;

interface LiveEventsContextValue {
  connected: boolean;
  subscribe: (listener: Listener) => () => void;
}

const LiveEventsContext = createContext<LiveEventsContextValue | null>(null);

/**
 * Opens ONE Server-Sent Events connection for the whole app and fans events
 * out to subscribed components. EventSource reconnects automatically.
 */
export function LiveEventsProvider({ children }: { children: ReactNode }) {
  const listeners = useRef(new Set<Listener>());
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const source = new EventSource(EVENTS_URL);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data) as LiveEvent | { type: 'ping' };
        if (event.type === 'ping') return;
        listeners.current.forEach((listener) => listener(event as LiveEvent));
      } catch {
        /* ignore malformed frames */
      }
    };
    return () => source.close();
  }, []);

  const value: LiveEventsContextValue = {
    connected,
    subscribe: (listener) => {
      listeners.current.add(listener);
      return () => listeners.current.delete(listener);
    },
  };

  return <LiveEventsContext.Provider value={value}>{children}</LiveEventsContext.Provider>;
}

export function useLiveConnection(): boolean {
  return useContext(LiveEventsContext)?.connected ?? false;
}

/** Calls `handler` for every live event; always uses the latest handler. */
export function useLiveEvents(handler: Listener): void {
  const ctx = useContext(LiveEventsContext);
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });
  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((event) => handlerRef.current(event));
  }, [ctx]);
}
