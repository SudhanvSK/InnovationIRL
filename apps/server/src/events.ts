// Console event bus: per-shop 200-event ring buffer and wildcard/shop subscribers.
import type { ConsoleEvent } from '@khata/core';

type Listener = (e: ConsoleEvent) => void;

const MAX_RECENT = 200;
const buffers = new Map<string, ConsoleEvent[]>();
const subscribers = new Map<string, Set<Listener>>();

function shopKeyFor(e: ConsoleEvent): string {
  return e.kind === 'scenario' ? 'scenarios' : e.shopId;
}

export function publish(e: ConsoleEvent): void {
  const key = shopKeyFor(e);
  let buf = buffers.get(key);
  if (!buf) {
    buf = [];
    buffers.set(key, buf);
  }
  buf.push(e);
  if (buf.length > MAX_RECENT) buf.shift();

  const direct = subscribers.get(key);
  if (direct) {
    for (const fn of direct) fn(e);
  }
  const wildcard = subscribers.get('*');
  if (wildcard) {
    for (const fn of wildcard) fn(e);
  }
}

/** Returns an unsubscribe function. */
export function subscribe(shopId: string, fn: Listener): () => void {
  let set = subscribers.get(shopId);
  if (!set) {
    set = new Set();
    subscribers.set(shopId, set);
  }
  set.add(fn);
  return () => {
    set.delete(fn);
    if (set.size === 0) subscribers.delete(shopId);
  };
}

export function recent(shopId: string): ConsoleEvent[] {
  return [...(buffers.get(shopId) ?? [])];
}
