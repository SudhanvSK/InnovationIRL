// Structured JSON logger with automatic redaction of sensitive keys and objects.
export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEY_RE = /name|phone|token|secret|key|authorization|cookie|password/i;

function sanitizeFields(fields?: Record<string, unknown>): Record<string, unknown> {
  if (!fields) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (k === 't' || k === 'level' || k === 'msg') continue;
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = '[redacted]';
    } else if (typeof v === 'object' && v !== null) {
      out[k] = '[object]';
    } else {
      out[k] = v;
    }
  }
  return out;
}

function writeLog(level: LogLevel, msg: string, fields?: Record<string, unknown>): void {
  const payload = { t: Date.now(), level, msg, ...sanitizeFields(fields) };
  console.log(JSON.stringify(payload));
}

export const log = {
  info(msg: string, fields?: Record<string, unknown>): void {
    writeLog('info', msg, fields);
  },
  warn(msg: string, fields?: Record<string, unknown>): void {
    writeLog('warn', msg, fields);
  },
  error(msg: string, fields?: Record<string, unknown>): void {
    writeLog('error', msg, fields);
  },
};
