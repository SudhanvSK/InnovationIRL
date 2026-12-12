// Hybrid logical clock (plan.md 6.1). String form: "<13-digit ms>-<4 base36 counter>-<deviceId>",
// so plain string comparison orders HLCs (ties broken by deviceId).

export type HlcState = { pt: number; c: number };
export type ParsedHlc = { pt: number; c: number; deviceId: string };

export const HLC_MAX_COUNTER = 36 ** 4 - 1; // 1,679,615

export function formatHlc(pt: number, c: number, deviceId: string): string {
  return `${String(pt).padStart(13, '0')}-${c.toString(36).padStart(4, '0')}-${deviceId}`;
}

export function parseHlc(hlc: string): ParsedHlc {
  const m = /^(\d{13})-([0-9a-z]{4})-(d[0-9a-z]{9})$/.exec(hlc);
  if (!m) throw new Error(`Invalid HLC: ${hlc}`);
  return { pt: Number(m[1]), c: parseInt(m[2] ?? '0', 36), deviceId: m[3] ?? '' };
}

function guard(state: HlcState): HlcState {
  return state.c > HLC_MAX_COUNTER ? { pt: state.pt + 1, c: 0 } : state;
}

/** Local event: advance the clock. */
export function tick(state: HlcState, now: number): HlcState {
  const pt = Math.max(state.pt, now);
  const c = pt === state.pt ? state.c + 1 : 0;
  return guard({ pt, c });
}

/** Remote HLC seen (pull): move the clock past it. */
export function receive(state: HlcState, remoteHlc: string, now: number): HlcState {
  const r = parseHlc(remoteHlc);
  const pt = Math.max(state.pt, r.pt, now);
  let c: number;
  if (pt === state.pt && pt === r.pt) c = Math.max(state.c, r.c) + 1;
  else if (pt === state.pt) c = state.c + 1;
  else if (pt === r.pt) c = r.c + 1;
  else c = 0;
  return guard({ pt, c });
}
