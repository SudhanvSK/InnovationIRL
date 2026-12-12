// `npm run i18n:check`: lists keys missing from kn.ts and hi.ts. Track D completes this in D2.
import { en } from './en';
import { hi } from './hi';
import { kn } from './kn';

for (const [name, table] of [['kn', kn], ['hi', hi]] as const) {
  const missing = Object.keys(en).filter((k) => !(k in table));
  console.log(`${name}: ${missing.length} missing${missing.length ? `: ${missing.join(', ')}` : ''}`);
}
