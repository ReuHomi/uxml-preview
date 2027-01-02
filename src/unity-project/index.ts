/**
 * Node-only entry point (uses `node:fs`). The main package entry stays
 * browser-safe, so this lives on its own `exports` subpath rather than
 * being folded into `src/index.ts`.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// The font asset reader needs no Node API, so it lives in font-asset.ts with its contract (rules
// C1-C9) and the main entry exports it too. This entry keeps exporting it for existing imports.
export { KNOWN_FONT_ASSET_FORMATS, readFontAsset } from './font-asset';
export type {
  FontAssetFormat,
  FontAssetNotRead,
  FontAssetRead,
  FontAssetResult,
  KnownFontAssetFormat,
} from './font-asset';
export type { FaceInfo } from '../render/measure';

export interface GuidIndex {
  /** Absolute path of the asset with this GUID, or null. */
  get(guid: string): string | null;
  /** Number of entries. Lets a host report an empty scan. */
  readonly size: number;
}

const EXCLUDED_DIRS = new Set(['Library', 'Temp', 'obj', '.git']);
/** Files open at one time. More gave no gain on 20,000 files and can hit the open-file limit. */
const READ_LIMIT = 32;
const GUID_LINE = /^guid:\s*([0-9a-fA-F]+)/m;

/**
 * Purpose: resolve a `project://database/Assets/...` reference whose file has
 * moved, by walking `.meta` files for their `guid:` line instead.
 * Deps/Effects: reads the directory tree under `projectRoot`; unreadable
 * `.meta` files are skipped rather than thrown, so one bad file cannot fail
 * the whole scan.
 */
export async function buildGuidIndex(projectRoot: string): Promise<GuidIndex> {
  const map = new Map<string, string>();
  const paths: string[] = [];
  await collectMetaPaths(projectRoot, paths);
  const guids = await readGuids(paths);
  // Two assets can share a GUID after a folder is copied. The last one in directory order wins.
  paths.forEach((path, index) => {
    const guid = guids[index] ?? null;
    if (guid !== null) map.set(guid, path.slice(0, -'.meta'.length));
  });
  return {
    get(guid: string): string | null {
      return map.get(guid) ?? null;
    },
    get size(): number {
      return map.size;
    },
  };
}

/** Appends every `.meta` path under `dir`, in directory order. */
async function collectMetaPaths(dir: string, out: string[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.has(entry.name)) await collectMetaPaths(path, out);
    } else if (entry.name.endsWith('.meta')) {
      out.push(path);
    }
  }
}

/** Ensures: `guids[i]` belongs to `paths[i]`, whatever order the reads finish in. */
async function readGuids(paths: readonly string[]): Promise<Array<string | null>> {
  const guids = new Array<string | null>(paths.length).fill(null);
  let next = 0;
  const reader = async (): Promise<void> => {
    while (next < paths.length) {
      const index = next++;
      guids[index] = await readGuid(paths[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(READ_LIMIT, paths.length) }, reader));
  return guids;
}

async function readGuid(metaPath: string): Promise<string | null> {
  let text: string;
  try {
    text = await readFile(metaPath, 'utf8');
  } catch {
    return null;
  }
  return GUID_LINE.exec(text)?.[1] ?? null;
}
