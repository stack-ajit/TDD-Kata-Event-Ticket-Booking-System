import { readdirSync } from 'node:fs';
import { join, parse, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Windows and macOS file systems ignore letter case, so imports of
 * "./EventForm" and "./eventForm" can resolve to the same file there while
 * Linux keeps them apart. Phase 12a broke `tsc` on Windows this way. No two
 * modules in one folder may share a name that differs only in case.
 */
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

describe('module names', () => {
  it.each(['src', 'tests'])('in %s/ no two modules in a folder differ only in case', (folder) => {
    const root = resolve(process.cwd(), folder);
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const file of walk(root)) {
      const { dir, name } = parse(file);
      const key = join(dir, name).toLowerCase();
      const previous = seen.get(key);
      const here = relative(root, file);
      if (previous && parse(previous).name !== name) clashes.push(`${previous} vs ${here}`);
      else if (!previous) seen.set(key, here);
    }
    expect(clashes).toEqual([]);
  });
});
