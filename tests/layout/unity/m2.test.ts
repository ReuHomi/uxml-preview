// @vitest-environment node

/**
 * M2 (0.9.0): judgment of the Unity 6.7 measurement bundle.
 *
 * Probes: tests/layout/unity/probes-0.9.0/*.uxml (each with its same-name .uss).
 * Dumps:  tests/layout/unity/6000.7.0f1/m2/<probe>.json, from PanelDump r4
 *         (probes-0.9.0/PanelDump.cs.txt) with -panelSize 400x300 -panelPixels,
 *         one Unity process per probe (dump-solo.sh). How to run: probes-0.9.0/README.md.
 * A probe whose dump is not in the repository is skipped, not passed.
 *
 * Written on 2026-12-12, BEFORE any 6.7 dump of these probes existed
 * (verification rule 3). Every expectation names its source:
 *   [manual]  the Unity 6.7 manual (pages named in the test);
 *   [report]  the 2026-12-11 Unity 6.7 change report (6.7 docs and release notes);
 *   [P-dump]  an earlier uxml-preview dump on 6000.0/6000.3;
 *   [G-dump]  a godot-uxml dump on 6000.3.24f1;
 *   [CSS]     the CSS rule, where the manual says the USS grammar follows CSS;
 *   [preview] what this preview draws today on an unmeasured ASSUMPTION — the dump
 *             judges the assumption, and a failure here means the preview is wrong.
 * Do not edit the expectations to match a dump. A failure is a finding: report it,
 * then decide the preview change (or the expectation's source was wrong) in a new commit.
 */

import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../../src/index';
import { layoutDocument, liveNodeCount, loadLayoutEngine } from '../../../src/layout/yoga';
import type { ElementNode } from '../../../src/model/types';

const DUMPS = 'tests/layout/unity/6000.7.0f1/m2/';
const PROBES = 'tests/layout/unity/probes-0.9.0/';

type Rgba = [number, number, number, number];
type Samples = Record<'c' | 'in-l' | 'in-r' | 'in-t' | 'in-b' | 'out-l' | 'out-r' | 'out-t' | 'out-b', Rgba | null>;
interface DumpElement {
  path: string; name: string; type: string;
  x: number; y: number; w: number; h: number;
  pickedAtCenter?: string | null;
  pixels?: Samples;
  style: Record<string, string>;
}
interface Dump {
  metadata: { dumperVersion: string; unityVersion: string; panel: { width: number; height: number } };
  elements: DumpElement[];
}

const has = (probe: string): boolean => existsSync(`${DUMPS}${probe}.json`);

function load(probe: string): Dump {
  const dump = JSON.parse(readFileSync(`${DUMPS}${probe}.json`, 'utf8')) as Dump;
  expect(dump.metadata.unityVersion, 'dumped on the 6.7 reference').toBe('6000.7.0f1');
  expect(dump.metadata.dumperVersion, 'PanelDump r4 (pickedAtCenter, pixels)').toBe('0.9.0-r4');
  expect(dump.metadata.panel).toEqual({ width: 400, height: 300 });
  return dump;
}

function el(dump: Dump, name: string): DumpElement {
  const hit = dump.elements.find(e => e.name === name);
  expect(hit, `element ${name} in the dump`).toBeDefined();
  return hit!;
}

/** A file whose canary kept its style was styled to the end (no unstyled-from-here). */
function styledToTheEnd(dump: Dump): void {
  expect(el(dump, 'canary').w, 'canary width: styling reached the last element').toBe(33);
}

const near = (px: Rgba | null | undefined, rgb: [number, number, number], tol = 6): boolean =>
  px != null && px.slice(0, 3).every((v, i) => Math.abs(v - rgb[i]!) <= tol);
const RED: [number, number, number] = [255, 0, 0];
const BLUE: [number, number, number] = [0, 0, 255];
const WHITE: [number, number, number] = [255, 255, 255];

/**
 * Pixel samples of one element, after the calibration of that file holds: the dumper's
 * row order (PixelAt ASSUMPTION) and the colour space. If calibration fails, no colour
 * judgment in that file is trusted.
 */
function pixels(dump: Dump, name: string): Samples {
  const rows = el(dump, 'cal-rows').pixels!;
  const grey = el(dump, 'cal-grey').pixels!;
  expect(near(rows['in-t'], RED) && near(rows['in-b'], BLUE), 'calibration: rows run top-down (red top, blue bottom)').toBe(true);
  expect(near(grey.c, [128, 128, 128], 3), `calibration: mid grey stays 128, got ${JSON.stringify(grey.c)}`).toBe(true);
  const samples = el(dump, name).pixels;
  expect(samples, `${name} has class m2-px`).toBeDefined();
  return samples!;
}

beforeAll(loadLayoutEngine);
afterEach(() => expect(liveNodeCount()).toBe(0));

// ---------------------------------------------------------------------------
describe.skipIf(!has('gap'))('L: gap (manual "USS supported properties")', () => {
  it('[preview vs dump] every named box of gap.uxml within 0.5 px', () => {
    const dump = load('gap');
    const doc = parse(readFileSync(`${PROBES}gap.uxml`, 'utf8'), '');
    const { styles, partStyles } = resolveStyles(doc, { theme: 'runtime' });
    const tree = layoutDocument(doc.root, styles, partStyles, {
      theme: 'runtime', size: { width: 400, height: 300 }, measureText: () => ({ width: 0, height: 0 }),
    });
    try {
      const walk = (n: ElementNode, out: Array<[string, ElementNode]>): Array<[string, ElementNode]> => {
        const name = n.attributes.find(a => a.name === 'name')?.value;
        if (name !== undefined) out.push([name, n]);
        n.children.forEach(c => walk(c, out));
        return out;
      };
      const named = walk(doc.root, []).filter(([name]) => !name.startsWith('g-pct'));
      expect(named.length).toBeGreaterThan(15);
      for (const [name, node] of named) {
        const b = tree.boxes.get(node.id)!;
        const u = el(dump, name);
        for (const [ours, unity, f] of [[b.left, u.x, 'x'], [b.top, u.y, 'y'], [b.width, u.w, 'w'], [b.height, u.h, 'h']] as const) {
          expect(Math.abs(ours - unity), `${name}.${f}: preview ${ours}, Unity ${unity}`).toBeLessThanOrEqual(0.5);
        }
      }
    } finally {
      tree.dispose();
    }
  });
  it('[manual] no trailing gap, gap between wrapped lines', () => {
    const dump = load('gap');
    expect(el(dump, 'g-col').h).toBe(80);
    expect(el(dump, 'g-wrap-3').y - el(dump, 'g-wrap-1').y).toBe(24);
    expect(el(dump, 'g-wrap-2').x - el(dump, 'g-wrap-1').x).toBe(100);
  });
});

// ---------------------------------------------------------------------------
describe.skipIf(!has('gradient'))('P: linear-gradient (manual "Set background images")', () => {
  const at = (name: string) => pixels(load('gradient'), name);
  it('[manual] to bottom: red at the top, blue at the bottom', () => {
    const p = at('gr-to-bottom');
    expect(p['in-t']![0]).toBeGreaterThan(200);
    expect(p['in-b']![2]).toBeGreaterThan(200);
  });
  it('[CSS] no direction means to bottom', () => {
    const a = at('gr-default'), b = at('gr-to-bottom');
    for (const k of ['in-t', 'c', 'in-b'] as const) expect(near(a[k], b[k]!.slice(0, 3) as [number, number, number], 3), k).toBe(true);
  });
  it('[manual] to right, 90deg and 0.25turn agree: red left, blue right', () => {
    for (const name of ['gr-to-right', 'gr-90deg', 'gr-quarter-turn']) {
      const p = at(name);
      expect(p['in-l']![0], `${name} left`).toBeGreaterThan(200);
      expect(p['in-r']![2], `${name} right`).toBeGreaterThan(200);
    }
  });
  it('[manual] px stop positions: a hard edge at 40 px', () => {
    const p = at('gr-px-stops');
    expect(near(p['in-l'], RED)).toBe(true);
    expect(near(p['in-r'], BLUE)).toBe(true);
  });
  it('[manual] four stops: the middle is between yellow and green', () => {
    const p = at('gr-four');
    expect(p.c![1]).toBeGreaterThan(200);
    expect(p.c![2]).toBeLessThan(60);
  });
  it('[CSS] interpolation in sRGB: the middle of red-blue is about (128, 0, 128)', () => {
    expect(near(at('gr-mid').c, [128, 0, 128], 20)).toBe(true);
  });
  it('[preview] the gradient fills the border box, under a transparent border', () => {
    expect(at('gr-border')['in-l']![0]).toBeGreaterThan(200);
  });
  it('[preview] background-size does not tile a gradient', () => {
    expect(at('gr-size')['in-r']![2]).toBeGreaterThan(200);
  });
  it('[preview] the tint colour does not change a gradient', () => {
    expect(near(at('gr-tint').c, WHITE)).toBe(true);
  });
});

describe.skipIf(!has('gradient-five'))('P: five stops (not in the manual)', () => {
  // Was [preview] "all five stops drawn" (in-r black). Replaced 2026-12-12 with the dump
  // (owner's decision card): Unity places all five stops (0/25/50/75/100%), keeps the
  // first four, and warns. Computed style: red 0%, yellow 25%, green 50%, blue 75%.
  it('[M2-dump] the first four stops are kept at their five-stop positions', () => {
    const dump = load('gradient-five');
    styledToTheEnd(dump);
    const p = pixels(dump, 'gr-five');
    expect(near(p['in-r'], BLUE), 'the fourth stop, not black').toBe(true);
    expect(near(p.c, [0, 255, 0], 20), 'green at 50%, not the 0/33/67/100% blend').toBe(true);
  });
});

describe.skipIf(!has('gradient-radial'))('X2: radial-gradient (manual "Set background images")', () => {
  it('[manual] ellipse at center: white centre, darker edge', () => {
    const p = pixels(load('gradient-radial'), 'gr-radial');
    expect(p.c![0]).toBeGreaterThan(230);
    expect(p['in-l']![0]).toBeLessThan(150);
  });
});

describe.skipIf(!has('gradient-radial-circle'))('X2: circle (manual: coerced to ellipse)', () => {
  it('[manual] drawn as the ellipse, styling not stopped', () => {
    const dump = load('gradient-radial-circle');
    styledToTheEnd(dump);
    const p = pixels(dump, 'gr-circle');
    expect(p.c![0]).toBeGreaterThan(230);
    expect(p['in-l']![0]).toBeLessThan(150);
  });
});

// ---------------------------------------------------------------------------
describe.skipIf(!has('zindex'))('X1: z-index ([report]: 6.7 docs say siblings only)', () => {
  const top = (name: string) => {
    const dump = load('zindex');
    return { picked: el(dump, name).pickedAtCenter, c: pixels(dump, name).c };
  };
  it('[report] z-index 1 raises the first sibling over the second', () => {
    const t = top('z1-a');
    expect(t.picked).toBe('z1-a');
    expect(near(t.c, RED)).toBe(true);
  });
  it('[report] without z-index the later sibling is on top', () => {
    const t = top('z0-a');
    expect(t.picked).toBe('z0-b');
    expect(near(t.c, BLUE)).toBe(true);
  });
  it('[report] z-index -1 puts the later sibling under the earlier one', () => {
    const t = top('zn-a');
    expect(t.picked).toBe('zn-a');
    expect(near(t.c, RED)).toBe(true);
  });
  // Was [report] "does not lift it" (zc-p2, blue). Replaced 2026-12-12 with the dump
  // (owner's decision card): the 6.7 docs say siblings only, but Unity lifted the child.
  it('[M2-dump] a child z-index lifts it over its parent\'s later sibling', () => {
    const t = top('zc-child');
    expect(t.picked).toBe('zc-child');
    expect(near(t.c, RED)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe.skipIf(!has('box-shadow'))('X3: box-shadow ([report] offsets, blur, spread, colour, inset; [CSS] meaning)', () => {
  const at = (name: string) => pixels(load('box-shadow'), name);
  it('offset: shadow right and below, none left and above', () => {
    const p = at('bs-offset');
    expect(near(p['out-r'], RED)).toBe(true);
    expect(near(p['out-b'], RED)).toBe(true);
    expect(near(p['out-l'], WHITE)).toBe(true);
    expect(near(p['out-t'], WHITE)).toBe(true);
  });
  it('blur: still red 2 px outside, where the blurred edge is 4 px away', () => {
    const p = at('bs-blur');
    expect(p['out-r']![0]).toBeGreaterThan(200);
    expect(p['out-r']![1]).toBeLessThan(100);
  });
  it('spread: red on all four sides', () => {
    const p = at('bs-spread');
    for (const k of ['out-l', 'out-r', 'out-t', 'out-b'] as const) expect(near(p[k], RED), k).toBe(true);
  });
  it('inset: red inside the left and top edges only', () => {
    const p = at('bs-inset');
    expect(near(p['in-l'], RED)).toBe(true);
    expect(near(p['in-t'], RED)).toBe(true);
    expect(near(p['in-r'], WHITE)).toBe(true);
    expect(near(p['in-b'], WHITE)).toBe(true);
  });
  it('no colour: a shadow is still drawn (CSS currentcolor)', () => {
    const p = at('bs-nocolor')['out-r']!;
    expect(p[0] + p[1] + p[2]).toBeLessThan(600);
  });
  it('none: no shadow', () => {
    expect(near(at('bs-none')['out-r'], WHITE)).toBe(true);
  });
});

describe.skipIf(!has('box-shadow-color-first'))('X3: colour first ([CSS] allows it)', () => {
  it('same shadow as offsets-first, styling not stopped', () => {
    const dump = load('box-shadow-color-first');
    styledToTheEnd(dump);
    expect(near(pixels(dump, 'bs-color-first')['out-r'], RED)).toBe(true);
  });
});

describe.skipIf(!has('box-shadow-two'))('X3: two shadows ([report] one per element)', () => {
  it('not both shadows drawn', () => {
    const dump = load('box-shadow-two');
    const p = pixels(dump, 'bs-two');
    expect(near(p['out-r'], RED) && near(p['out-l'], BLUE)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe.skipIf(!has('filter-builtin'))('filter: the 6.7 built-in list ([report] built-in-filters 6.7)', () => {
  const at = (name: string) => pixels(load('filter-builtin'), name).c!;
  it('no filter: red', () => expect(near(at('f-none'), RED)).toBe(true));
  it('grayscale(1): grey', () => {
    const c = at('f-grayscale');
    expect(Math.abs(c[0] - c[1]) <= 10 && Math.abs(c[1] - c[2]) <= 10).toBe(true);
  });
  it('invert(1): cyan', () => expect(near(at('f-invert'), [0, 255, 255], 30)).toBe(true));
  it('opacity(0): the white stage shows through', () => expect(near(at('f-opacity'), WHITE)).toBe(true));
  it('contrast(0): mid grey', () => expect(near(at('f-contrast'), [128, 128, 128], 20)).toBe(true));
});

for (const fn of ['brightness', 'saturate'] as const) {
  describe.skipIf(!has(`filter-${fn}`))(`filter: ${fn}() ([report] not on the 6.7 built-in list)`, () => {
    it('not applied, styling not stopped', () => {
      const dump = load(`filter-${fn}`);
      styledToTheEnd(dump);
      expect(near(pixels(dump, `f-${fn}`).c, RED)).toBe(true);
    });
  });
}

// ---------------------------------------------------------------------------
describe.skipIf(!has('godot-selected'))('G conflict A6: :selected', () => {
  // Was [manual] ":selected matches nothing" (100). Replaced 2026-12-12 with the dump
  // (owner's decision card): on a checked Toggle :selected matches like :checked.
  it('[M2-dump] :selected matches a checked Toggle, as :checked does', () => {
    const dump = load('godot-selected');
    styledToTheEnd(dump);
    expect(el(dump, 't-selected').w).toBe(150);
    expect(el(dump, 't-checked').w).toBe(150);
  });
});

describe.skipIf(!has('godot-invalid-value'))('G conflict A11: an unreadable value', () => {
  // Was [G-dump] "applies the zero value" (x 0). Replaced 2026-12-12 with the dump
  // (owner's decision card): Unity warns, computes Auto, and the child sits at the far
  // end (180 = 200 - 20). Why Auto lands there is not explained yet: needs another probe.
  it('[M2-dump] align-items: bogus wins over center; the child sits at the end', () => {
    const dump = load('godot-invalid-value');
    styledToTheEnd(dump);
    expect(el(dump, 'iv-box').style['alignItems']).toBe('Auto');
    expect(el(dump, 'iv-child').x - el(dump, 'iv-box').x).toBe(180);
    expect(el(dump, 'iv-ref-child').x - el(dump, 'iv-ref').x).toBe(90);
  });
});

describe.skipIf(!has('godot-font-size-percent'))('G conflict A13: font-size %', () => {
  // Was [P-dump t2-percent] "read as 50 px" (6000.0/6000.3). Replaced 2026-12-12 with the
  // dump (owner's decision card): 6.7 takes half the parent. The 6.0/6.3 value stays in
  // tests/layout/unity/6000.3.25f1/*/t2-percent.json.
  it('[M2-dump] 50% under 20 px is 10 px on 6.7', () => {
    const dump = load('godot-font-size-percent');
    styledToTheEnd(dump);
    expect(el(dump, 'fs-plain').style['fontSize']).toBe('20');
    expect(el(dump, 'fs-percent').style['fontSize']).toBe('10');
  });
});

describe.skipIf(!has('godot-flex-single'))('G conflict A14: flex with one value', () => {
  // Was [CSS] "flex: 30px is 1 1 30px" (113.3 / 86.7). Replaced 2026-12-12 with the dump
  // (owner's decision card): flex: <length> does not grow (0 1 <length>), so flex: 2
  // takes all 170 px left in the 300 px row beside the 100 px item and the 30 px one.
  it('[M2-dump] flex: 2 is 2 1 0, flex: 30px is 0 1 30px', () => {
    const dump = load('godot-flex-single');
    styledToTheEnd(dump);
    expect(Math.abs(el(dump, 'fx-number').w - 170)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(el(dump, 'fx-length').w - 30)).toBeLessThanOrEqual(0.5);
  });
});

// ---------------------------------------------------------------------------
describe.skipIf(!has('namespace-full-button'))('F1: a Button by its full type name', () => {
  it('[manual "UXML"] creates a Button', () => {
    const dump = load('namespace-full-button');
    styledToTheEnd(dump);
    expect(el(dump, 'ns-full').type).toBe('Button');
  });
});

describe.skipIf(!has('namespace-other-label'))('F1: a Label in a namespace without that type', () => {
  it('[manual "UXML"] is not created as a UnityEngine Label; the rest of the file still loads', () => {
    const dump = load('namespace-other-label');
    styledToTheEnd(dump);
    expect(dump.elements.some(e => e.name === 'ns-other' && e.type === 'Label')).toBe(false);
  });
});
