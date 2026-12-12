// Text helpers for names and phones. Mask before logging or showing on the console (AGENTS.md rule 6).

/** Lowercase, trimmed, single spaces: used for search (name_norm) and duplicate detection. */
export function normalizeName(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Strip non-digits, drop a leading 91 or 0; returns a 10-digit Indian mobile or null. */
export function normalizePhone(s: string): string | null {
  let d = s.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** "9876543210" -> "98xxxxx210". */
export function maskPhone(p: string): string {
  if (p.length < 5) return 'x'.repeat(p.length);
  return `${p.slice(0, 2)}${'x'.repeat(p.length - 5)}${p.slice(-3)}`;
}

/** "Ramesh Kumar" -> "R*** K."; "Ramesh" -> "R***". */
export function maskName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) return '***';
  const last = parts.length > 1 ? parts[parts.length - 1] : undefined;
  return last ? `${first[0]}*** ${last[0]}.` : `${first[0]}***`;
}
