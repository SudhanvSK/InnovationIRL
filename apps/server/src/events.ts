// Console event bus. Phase 0 stub: in-memory list and subscribers. Track B replaces it in B4 (keep these signatures).
import type { ConsoleEvent } from '@khata/core';

type Listener = (e: ConsoleEvent) => void;
const listeners = new Set<Listener>();
const recent: ConsoleEvent[] = [];

export function publish(e: ConsoleEvent): void {
  recent.push(e);
  if (recent.length > 500) recent.shift();
  for (const l of listeners) l(e);
}

/** Returns an unsubscribe function. */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function recentEvents(): ConsoleEvent[] {
  return [...recent];
}
