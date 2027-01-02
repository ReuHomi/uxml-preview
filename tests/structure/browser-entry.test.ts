// @vitest-environment node

/**
 * The main entry must load in a browser, so no module that it reaches may import a Node builtin.
 * It also gives the font asset reader, which is pure text parsing (issue #48).
 */

import { existsSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import * as main from '../../src/index';
import * as unityProject from '../../src/unity-project/index';

const BUILTINS = new Set(builtinModules);

/** Every module specifier that `entry` reaches through value imports, by the file that names it. */
function reached(entry: string): Map<string, string[]> {
  const files = new Map<string, string[]>();
  const queue = [resolve(process.cwd(), entry)];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    const text = readFileSync(file, 'utf8');
    const specifiers = [
      ...text.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm),
      ...text.matchAll(/\bimport\(\s*['"]([^'"]+)['"]/g),
    ].map((match) => match[1]!);
    files.set(file, specifiers);
    for (const specifier of specifiers) {
      if (!specifier.startsWith('.')) continue;
      const base = resolve(dirname(file), specifier);
      queue.push(existsSync(`${base}.ts`) ? `${base}.ts` : resolve(base, 'index.ts'));
    }
  }
  return files;
}

const nodeImports = (entry: string): string[] =>
  [...reached(entry).values()].flat().filter((name) => name.startsWith('node:') || BUILTINS.has(name));

describe('the main entry', () => {
  it('reaches no Node builtin', () => {
    expect(reached('src/index.ts').size).toBeGreaterThan(20);
    expect(nodeImports('src/index.ts')).toEqual([]);
    // The same walk does find them behind the Node entry.
    expect(nodeImports('src/unity-project/index.ts')).toEqual(['node:fs/promises', 'node:path']);
  });

  it('gives the same font asset reader as uxml-preview/unity-project', () => {
    expect(main.readFontAsset).toBeTypeOf('function');
    expect(main.readFontAsset).toBe(unityProject.readFontAsset);
    expect(main.KNOWN_FONT_ASSET_FORMATS).toBe(unityProject.KNOWN_FONT_ASSET_FORMATS);
  });
});
