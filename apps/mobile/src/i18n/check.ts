/// <reference types="node" />
// `npm run i18n:check [-- --fix]`: checks used t() keys, missing kn/hi keys, and {param} mismatches.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { en } from './en';
import { hi } from './hi';
import { kn } from './kn';

const CALL_RE = /\bt\(\s*(['"])([a-zA-Z0-9_.]+)\1\s*,\s*(['"])((?:\\.|(?!\3).)*)\3/g;
const PARAM_RE = /\{(\w+)\}/g;

function unescapeLiteral(raw: string): string {
  return raw.replace(/\\(.)/g, (_, ch: string) => {
    if (ch === 'n') return '\n';
    if (ch === 'r') return '\r';
    if (ch === 't') return '\t';
    return ch;
  });
}

function walkTsFiles(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full.endsWith(join('src', 'i18n'))) continue;
      walkTsFiles(full, out);
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      out.push(full);
    }
  }
}

function extractParams(text: string): string[] {
  const names = new Set<string>();
  for (const m of text.matchAll(PARAM_RE)) {
    if (m[1]) names.add(m[1]);
  }
  return [...names].sort();
}

function main(): void {
  const fix = process.argv.includes('--fix');
  const root = process.cwd();
  const mobileRoot = resolve(root, 'apps', 'mobile');
  const files: string[] = [];
  walkTsFiles(join(mobileRoot, 'src'), files);
  walkTsFiles(join(mobileRoot, 'app'), files);

  const used = new Map<string, { fallback: string; files: Set<string> }>();
  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    const rel = file.slice(root.length + 1).replace(/\\/g, '/');
    for (const m of content.matchAll(CALL_RE)) {
      const key = m[2];
      const rawFallback = m[4];
      if (!key || rawFallback === undefined) continue;
      const fallback = unescapeLiteral(rawFallback);
      const existing = used.get(key);
      if (existing) {
        existing.files.add(rel);
      } else {
        used.set(key, { fallback, files: new Set([rel]) });
      }
    }
  }

  const enMap: Record<string, string> = { ...en };
  let enMissing = [...used.keys()].filter((k) => !(k in enMap)).sort();

  if (fix && enMissing.length > 0) {
    const enPath = join(mobileRoot, 'src', 'i18n', 'en.ts');
    const raw = readFileSync(enPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const match = /\r?\n\};(?:\r?\n)?\s*$/.exec(raw);
    if (!match) {
      throw new Error('Could not find closing "};" line in en.ts');
    }
    const before = raw.slice(0, match.index);
    const after = raw.slice(match.index);
    const needsComma = !before.trimEnd().endsWith(',') && !before.trimEnd().endsWith('{');
    const prefix = needsComma ? `${before},` : before;
    const additions = enMissing
      .map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(used.get(k)!.fallback)},`)
      .join(eol);
    writeFileSync(enPath, `${prefix}${eol}${additions}${after}`, 'utf8');
    for (const k of enMissing) {
      enMap[k] = used.get(k)!.fallback;
    }
    enMissing = [];
  }

  const enKeys = Object.keys(enMap);
  const knMissing = enKeys.filter((k) => !(k in kn));
  const hiMissing = enKeys.filter((k) => !(k in hi));

  const mismatches: { lang: string; key: string; expected: string[]; actual: string[] }[] = [];
  for (const key of enKeys) {
    const expected = extractParams(enMap[key]!);
    for (const [lang, table] of [['kn', kn], ['hi', hi]] as const) {
      if (!(key in table)) continue;
      const actual = extractParams(table[key]!);
      if (expected.join(',') !== actual.join(',')) {
        mismatches.push({ lang, key, expected, actual });
      }
    }
  }

  console.log(
    `used ${used.size} keys | en missing ${enMissing.length} | kn missing ${knMissing.length} | hi missing ${hiMissing.length} | param mismatches ${mismatches.length}`,
  );
  for (const key of enMissing) {
    const where = [...used.get(key)!.files].join(', ');
    console.log(`  en missing: ${key} (${where})`);
  }
  for (const m of mismatches) {
    console.log(`  param mismatch (${m.lang}): ${m.key} expected {${m.expected.join(', ')}} got {${m.actual.join(', ')}}`);
  }

  if (enMissing.length > 0 || mismatches.length > 0) {
    process.exit(1);
  }
}

main();
