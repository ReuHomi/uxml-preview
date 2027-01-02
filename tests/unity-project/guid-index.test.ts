/**
 * Node-only: this is the fs-touching sibling to the resolveAsset path
 * fallback. Both the VSCode extension and the (planned) CLI need "path moved,
 * only the GUID is still good" lookups, so the logic lives here once instead
 * of twice.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, readdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildGuidIndex } from '../../src/unity-project/index';

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'uxml-preview-guid-'));

  await mkdir(join(root, 'Assets', 'UI'), { recursive: true });
  await writeFile(
    join(root, 'Assets', 'UI', 'icon.png.meta'),
    'fileFormatVersion: 2\nguid: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
  );

  // No guid line at all — must be skipped, not crash the scan.
  await writeFile(
    join(root, 'Assets', 'UI', 'broken.png.meta'),
    'fileFormatVersion: 2\nlabels:\n  - foo\n',
  );

  // Sits inside an excluded folder — must not be picked up even though the
  // guid line is well-formed.
  await mkdir(join(root, 'Library', 'ShaderCache'), { recursive: true });
  await writeFile(
    join(root, 'Library', 'ShaderCache', 'ghost.shader.meta'),
    'fileFormatVersion: 2\nguid: bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
  );
  await mkdir(join(root, 'Temp'), { recursive: true });
  await writeFile(
    join(root, 'Temp', 'stale.asset.meta'),
    'fileFormatVersion: 2\nguid: cccccccccccccccccccccccccccccccc\n',
  );
  await mkdir(join(root, 'obj'), { recursive: true });
  await writeFile(
    join(root, 'obj', 'gen.cs.meta'),
    'fileFormatVersion: 2\nguid: dddddddddddddddddddddddddddddddd\n',
  );
  await mkdir(join(root, '.git'), { recursive: true });
  await writeFile(
    join(root, '.git', 'x.meta'),
    'fileFormatVersion: 2\nguid: eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee\n',
  );
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('buildGuidIndex', () => {
  it('resolves a known guid to its asset path', async () => {
    const index = await buildGuidIndex(root);
    expect(index.get('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')).toBe(
      join(root, 'Assets', 'UI', 'icon.png'),
    );
  });

  it('returns null for a guid that is not in the project', async () => {
    const index = await buildGuidIndex(root);
    expect(index.get('00000000000000000000000000000000')).toBeNull();
  });

  it('does not index .meta files inside Library, Temp, obj, or .git', async () => {
    const index = await buildGuidIndex(root);
    expect(index.get('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')).toBeNull();
    expect(index.get('cccccccccccccccccccccccccccccccc')).toBeNull();
    expect(index.get('dddddddddddddddddddddddddddddddd')).toBeNull();
    expect(index.get('eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee')).toBeNull();
  });

  it('skips a .meta file with no guid line rather than throwing', async () => {
    const index = await buildGuidIndex(root);
    expect(index.size).toBe(1);
  });

  it('reports size equal to the number of indexed entries', async () => {
    const index = await buildGuidIndex(root);
    expect(index.size).toBe(1);
  });
});

/**
 * A copied folder gives two assets one GUID. Unity reports that as an error; this index has to
 * give one answer. It keeps the last asset in directory order, whichever file is read first.
 */
describe('buildGuidIndex with a GUID that two assets share', () => {
  it('keeps the last asset in directory order, also when that file is the smallest to read', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uxml-preview-guid-dup-'));
    try {
      const guid = 'f'.repeat(32);
      for (let i = 0; i < 300; i++) await writeFile(join(dir, `a${i}.png.meta`), `guid: ${guid}\n`);
      const metas = (await readdir(dir)).filter((name) => name.endsWith('.meta'));
      // Every file but the last is slow to read, so the last one also finishes early.
      for (const name of metas.slice(0, -1)) {
        await writeFile(join(dir, name), `guid: ${guid}\n${'#'.repeat(200_000)}`);
      }
      const index = await buildGuidIndex(dir);
      expect(index.size).toBe(1);
      expect(index.get(guid)).toBe(join(dir, metas.at(-1)!.slice(0, -'.meta'.length)));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('follows directory order across folders', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uxml-preview-guid-dup-'));
    try {
      const guid = 'f'.repeat(32);
      for (const name of ['A', 'B', 'C']) {
        await mkdir(join(dir, name));
        await writeFile(join(dir, name, 'icon.png.meta'), `guid: ${guid}\n`);
      }
      const last = (await readdir(dir)).at(-1)!;
      const index = await buildGuidIndex(dir);
      expect(index.get(guid)).toBe(join(dir, last, 'icon.png'));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
