// Tiny glob matcher for ownership.json (no dependency).
// Supports: `**` (any characters, including /), `*` (any characters except /), `?` (one character except /),
// `{a,b}` alternatives, and a leading `!` to exclude.

const cache = new Map();

/** Convert one glob (without leading `!`) to a RegExp that matches a whole repo-relative path. */
export function globToRegExp(glob) {
  const hit = cache.get(glob);
  if (hit) return hit;
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        // `**/` matches zero or more folders; a bare `**` matches anything.
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else {
        re += '[^/]*';
      }
    } else if (ch === '?') {
      re += '[^/]';
    } else if (ch === '{') {
      const end = glob.indexOf('}', i);
      if (end === -1) {
        re += '\\{';
      } else {
        const parts = glob.slice(i + 1, end).split(',').map(escape);
        re += `(?:${parts.join('|')})`;
        i = end;
      }
    } else {
      re += escape(ch);
    }
  }
  const out = new RegExp(`^${re}$`);
  cache.set(glob, out);
  return out;
}

function escape(s) {
  return s.replace(/[.+^$()|[\]\\]/g, '\\$&');
}

/** True if `file` matches at least one positive glob and no `!` glob. */
export function matchesAny(file, globs) {
  const path = file.replace(/\\/g, '/');
  let included = false;
  for (const g of globs) {
    if (g.startsWith('!')) {
      if (globToRegExp(g.slice(1)).test(path)) return false;
    } else if (!included && globToRegExp(g).test(path)) {
      included = true;
    }
  }
  return included;
}
