import type { Rect } from './harness';

/**
 * Parts Unity builds that this renderer deliberately does not.
 *
 * A scrollbar's internals are out of scope for S1 (the plan draws a static
 * screen; dragging, wheeling and scroll position are all out), but the dump
 * reports them because they are real elements with names. Without this list
 * every ScrollView case would fail with fourteen `MISSING` entries that say
 * nothing about whether the layout is right.
 *
 * A list rather than a filter on `unity-`, for the reason the divergence list
 * is a list: `unity-content-viewport` is also a Unity-made element, and it is
 * one we must reproduce exactly. A pattern would quietly excuse it too.
 *
 * Matched on the base name — the dumper suffixes repeats `#1`, `#2`, since the
 * horizontal and vertical scrollers hold identically named parts.
 */
export const NOT_REPRODUCED = new Set([
  'unity-low-button',
  'unity-high-button',
  'unity-slider',
  'unity-drag-container',
  'unity-tracker',
  'unity-dragger-border',
  'unity-dragger',
]);

export function baseName(key: string): string {
  const hash = key.indexOf('#');
  return hash === -1 ? key : key.slice(0, hash);
}

const FIELDS = ['x', 'y', 'width', 'height'] as const;
const TOLERANCE_PX = 0.5;

interface Mismatch {
  element: string;
  field: keyof Rect;
  ours: number | undefined;
  unity: number;
}

/** Count a missing element as four differences. Never score a damaged reference. */
export function compareGeometry(ours: Record<string, Rect>, unity: Record<string, Rect>) {
  const mismatches: Mismatch[] = [];
  let compared = 0;
  for (const [element, expected] of Object.entries(unity)) {
    const actual = Object.hasOwn(ours, element) ? ours[element] : undefined;
    const skip = actual === undefined && NOT_REPRODUCED.has(baseName(element));
    for (const field of FIELDS) {
      const want = expected?.[field];
      if (!Number.isFinite(want)) throw new Error(`Measure ${element}.${field} again. The Unity value is invalid.`);
      if (skip) continue;
      compared++;
      const got = actual?.[field];
      if (got === undefined || !Number.isFinite(got) || Math.abs(got - want) > TOLERANCE_PX) {
        mismatches.push({ element, field, ours: got, unity: want });
      }
    }
  }
  if (!compared) throw new Error('The Unity dump contains no coordinates to compare.');
  return { compared, mismatches };
}
