// Phone clock (plan.md 6.1): now = Date.now() + simulatedSkewMs + clockOffsetMs.
// deviceNow() is the (possibly skewed) phone clock: the sync client stamps sentAt and measures round trips with it.
// correctedNow() adds the offset learned from the server: the engine uses it for HLCs, wall times and day keys.
let skewMs = 0;
let offsetMs = 0;

export function deviceNow(): number {
  return Date.now() + skewMs;
}

export function correctedNow(): number {
  return deviceNow() + offsetMs;
}

export function setSkewMs(ms: number): void {
  skewMs = Number.isFinite(ms) ? Math.round(ms) : 0;
}

export function setOffsetMs(ms: number): void {
  offsetMs = Number.isFinite(ms) ? Math.round(ms) : 0;
}

export function getClockState(): { skewMs: number; offsetMs: number } {
  return { skewMs, offsetMs };
}
