// The screens run in the TV's Chromium 85. esbuild lowers newer syntax for it, but not newer
// built-in methods: one of those throws on the TV only (Array.prototype.at did, 2026-11-27).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Built-ins Chromium 85 lacks, and the version that brought them. */
const MISSING: Array<[RegExp, string]> = [
  [/\.at\(/, 'Array/String .at() (Chrome 92)'],
  [/\.findLast(Index)?\(/, '.findLast() (Chrome 97)'],
  [/\bstructuredClone\(/, 'structuredClone (Chrome 98)'],
  [/\bObject\.hasOwn\(/, 'Object.hasOwn (Chrome 93)'],
  [/\.toSorted\(|\.toReversed\(|\.toSpliced\(|\.with\(/, 'change-array-by-copy (Chrome 110)'],
  [/\bAbortSignal\.timeout\(/, 'AbortSignal.timeout (Chrome 103)'],
];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('code the TV\'s web engine runs', () => {
  it('uses no built-in Chromium 85 lacks', () => {
    // Tests run from the repository root.
    const found = ['src/ui', 'src/shared', 'src/tv', 'src/host'].flatMap(sources).flatMap((file) => {
      const code = readFileSync(file, 'utf8');
      return MISSING.filter(([pattern]) => pattern.test(code)).map(([, what]) => `${file}: ${what}`);
    });
    expect(found).toEqual([]);
  });
});
