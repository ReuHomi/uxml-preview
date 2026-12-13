// @vitest-environment node

/**
 * Golden tests, in two halves that answer different questions.
 *
 *   Regression — did our own output change? Compares against snapshots in
 *   tests/golden/snapshots/. No Unity, no browser, runs on every commit.
 *
 *   Accuracy — do we match Unity? Compares against tests/golden/unity/, which
 *   only exists once someone runs tools/UxmlLayoutDump.cs. Missing ground truth
 *   is reported as unmeasured and skipped: a build cannot fail for lacking a
 *   file no machine can generate, and an unmeasured case must never read as a
 *   passing one.
 *
 * Geometry is compared, not pixels. Unity draws text with its own font asset
 * and the browser does not, so a pixel diff over a case set with any text in it
 * measures font choice more than layout.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadLayoutEngine } from '../../src/layout/yoga';
import { CASES } from './cases';
import { baseName, compareGeometry, NOT_REPRODUCED } from './compare';
import { runCase } from './harness';
import { panelToGolden } from './panel-dump';
import type { PanelDumpFile } from './panel-dump';
import type { CaseGeometry, Rect } from './harness';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SNAPSHOTS = join(HERE, 'snapshots');
const UNITY = join(HERE, 'unity');
const ACCURACY_DOC = join(HERE, '..', '..', 'docs', 'accuracy.md');

/** Set GOLDEN_UPDATE=1 to rewrite the snapshots after an intended change. */
const UPDATING = process.env['GOLDEN_UPDATE'] === '1';

beforeAll(async () => {
  await loadLayoutEngine();
  if (UPDATING) mkdirSync(SNAPSHOTS, { recursive: true });
});

function snapshotPath(name: string): string {
  return join(SNAPSHOTS, `${name}.json`);
}

function readJson<T>(path: string): T | null {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : null;
}

describe('regression: our own output is stable', () => {
  for (const golden of CASES) {
    it(`${golden.name} — ${golden.question}`, () => {
      const actual = runCase(golden);
      const path = snapshotPath(golden.name);

      if (UPDATING || !existsSync(path)) {
        // Says so out loud. A snapshot is written from *our own output*, so a
        // new case goes green the moment it is added while having settled
        // nothing — the one way a golden set can grow without gaining value.
        // Whether the numbers are right is the accuracy half's question, and
        // that half needs a Unity dump this case may not have yet.
        console.info(
          `WROTE SNAPSHOT ${golden.name} from current output — regression baseline ` +
            'only, NOT evidence it matches Unity',
        );
        mkdirSync(SNAPSHOTS, { recursive: true });
        writeFileSync(path, `${JSON.stringify(actual, null, 2)}\n`, 'utf8');
        return;
      }
      expect(actual).toEqual(readJson<CaseGeometry>(path));
    });
  }
});

interface UnityDump {
  metadata?: {
    unityVersion: string;
    unityRevision: string;
    pixelsPerPoint: number;
    editorSkin?: string;
    editorFont: { name: string; size: number; style: string };
    systemFont: {
      smoothing: string;
      smoothingType: string;
      smoothingGamma: string;
      appliedDpi: string;
    };
    dumpedAtUtc: string;
  };
  panel: { width: number; height: number };
  elements: Record<string, Rect>;
  resources?: Record<
    string,
    { hasResolvedBackground: boolean; type: string; name: string; assetPath: string }
  >;
}

/**
 * Differences we have characterised and chosen not to paper over.
 *
 * Listed rather than tolerated: the comparison still has to produce exactly
 * these and no others, so a divergence that gets fixed upstream, or spreads,
 * fails the run instead of blending into an allowance.
 */
interface KnownDivergence {
  case: string;
  element: string;
  field: keyof Rect;
  reason: string;
}

const KNOWN_DIVERGENCES: KnownDivergence[] = [
  {
    case: 'percent-without-parent-size',
    element: 'unsized',
    field: 'height',
    reason:
      'yoga-layout 3.2.1 resolves a main-axis percentage against an indefinite ' +
      'parent (150); the Yoga vendored in UI Toolkit 6000.0.40f1 treats it as 0. ' +
      'Not configurable: no Errata, useWebDefaults or flex-basis setting ' +
      "reproduces Unity's answer without breaking cases that currently match. " +
      'See docs/accuracy.md.',
  },
  {
    case: 'percent-without-parent-size',
    element: 'pct-in-unsized',
    field: 'height',
    reason: 'Follows from the parent above resolving to 150 rather than 0.',
  },

  /**
   * The representative screen, whose divergences are two kinds and no more.
   *
   * Most of them are text measurement, and measured to be so. The Footer is a
   * fixed width holding a flexible DetailPanel beside a 96px ActionBar, and the
   * boundary between them is pushed by the Labels' min-content width. Both
   * engines shrink the ActionBar for exactly that reason — Unity to 93, this
   * renderer to 85 — and pinning the Labels to a fixed width collapses our
   * excess to the same 3px Unity has. The mechanism agrees; the glyph widths do
   * not, and cannot: a browser has no access to Unity's font asset. This is the
   * same fact that made pixel diffing useless (docs/accuracy.md), showing up in
   * coordinates instead of colours.
   */
  ...(
    [
      ['DetailPanel', 'width'],
      ['ItemName', 'width'],
      ['ItemDesc', 'width'],
      ['ActionBar', 'x'],
      ['ActionBar', 'width'],
      ['UseButton', 'x'],
      ['UseButton', 'width'],
      ['DropButton', 'x'],
      ['DropButton', 'width'],
    ] as const
  ).map(([element, field]) => ({
    case: 'inventory',
    element,
    field,
    reason:
      'Text measurement. The Footer boundary is set by the Labels\' min-content ' +
      'width; Unity shrinks the 96px ActionBar to 92 and we shrink it to 85, and ' +
      'pinning the Labels reduces our excess to the same 3px. Not reproducible: ' +
      'the browser cannot measure Unity\'s font asset. Unity\'s side is the solo dump ' +
      '(292/92); a session that drew other cases first gives 291/93, because the ' +
      'Standard generator\'s text width depends on what the process drew before ' +
      '(docs/accuracy.md, bundle A plan 27-2).',
  })),

  // Bundle G, the settings screen in English and Korean: the footer row is sized by its
  // Buttons' and RepeatButtons' text (align-items: flex-start), so their widths and the x of
  // what follows are text measurement, the same kind as the inventory footer above. Six per
  // case; every other value of the two screens matches, Slider parts included
  // (tests/contract-070/bundle-g.test.ts judges the same screen exactly with Unity's text sizes).
  ...(['settings', 'settings-ko'] as const).flatMap((name) =>
    (
      [
        ['apply', 'width'],
        ['cancel', 'x'],
        ['cancel', 'width'],
        ['minus', 'x'],
        ['plus', 'x'],
        ['plus', 'width'],
      ] as const
    ).map(([element, field]) => ({
      case: name,
      element,
      field,
      reason:
        'Text measurement. The footer row takes its width from the button text; the harness ' +
        'measures half an em per character, Unity its font asset. bundle-g.test.ts, with ' +
        'Unity\'s text sizes, matches every one of these.',
    })),
  ),

  // ItemDesc.height and ItemDesc.y left this list in 0.7.0 (bundle A, A2): the theme now
  // gives Label flex-shrink 0, measured in both themes (probe-editor-070, probe-panel
  // c07-existing), and both values match Unity. They were a missing theme value, as the
  // 2026-10-16 adversarial review found, not text measurement.

  // Sub-pixel by the plan's own standard. Success criterion 2 allows 1px; the
  // comparator holds 0.5 so that real drift is still visible everywhere else,
  // which means these have to be named rather than tolerated away globally.
  ...(
    [
      ['TitleLabel', 'y'],
      ['CloseButton', 'y'],
    ] as const
  ).map(([element, field]) => ({
    case: 'inventory',
    element,
    field,
    reason:
      '1px, inside success criterion 2\'s tolerance. Listed rather than absorbed ' +
      'into the comparator, which stays at 0.5px so that drift elsewhere still fails.',
  })),

  /**
   * The one structural divergence left, and it is characterised rather than
   * understood.
   *
   * A wrapped content container: Unity clamps it to the viewport (177) and lets
   * the rows overflow, while Yoga grows it to the content (200). The obvious
   * fix is measured and rejected — `flex-shrink: 1` with `min-height: 0` lands
   * this case exactly on 177 and breaks `scrollview-overflowing`, where the
   * container drops from 180 to 100 and its children compress from 60 to 33.
   * Unity keeps 180 there. So the two directions genuinely want different
   * answers, and no single declaration on the part gives both.
   *
   * Left alone deliberately. Making it direction-conditional would be a rule
   * fitted to two data points, which is the kind of correction CLAUDE.md's
   * first rule exists to forbid.
   *
   * **The open question is Unity's rule, not our fix.** We know what Unity does
   * in these two cases and that no single declaration produces both; we do not
   * know what decides it. A handful of wrap cases — wrapped inside an explicitly
   * sized ScrollView, wrapped with a single line, wrapped in a row-direction
   * viewport — would probably expose it, and that is where to resume.
   */
  {
    case: 'inventory',
    element: 'unity-content-container',
    field: 'height',
    reason:
      'Yoga grows a wrapped container to its content (200); Unity clamps it to the ' +
      'viewport (177) and overflows. Shrinking to match breaks the column case, ' +
      'where Unity grows past the viewport instead. Unity\'s actual rule is not yet ' +
      'identified — this is unmeasured, not unfixable. See the 2026-08-06 rows.',
  },
];

describe('accuracy: we match Unity', () => {
  const measured = CASES.filter((c) => c.measuresText !== true);
  const coordinateCases = measured.filter((c) => c.measuresResources !== true);

  it('reports how much ground truth exists', () => {
    const present = measured.filter((c) => existsSync(join(UNITY, `${c.name}.json`)));
    const missing = measured.filter((c) => !existsSync(join(UNITY, `${c.name}.json`)));
    // Named, not just counted. A case with a regression snapshot and no Unity
    // dump looks finished from every other angle, so this is the only place it
    // is visible — and it stays visible until someone runs the dump.
    if (missing.length > 0) {
      console.info(
        `UNMEASURED against Unity (${missing.length}): ${missing.map((c) => c.name).join(', ')}` +
          ' — run tools/UxmlLayoutDump.cs',
      );
    }
    // Coverage, not accuracy, and labelled as such because the two get quoted
    // interchangeably otherwise. The accuracy figure is 242/244 compared values
    // (docs/accuracy.md); this line only says how many cases have a baseline at
    // all, so that a green run is never mistaken for a verified one.
    console.info(
      `Unity ground-truth COVERAGE (not accuracy): ${present.length}/${measured.length} ` +
        'measurement cases have a baseline' +
        (present.length === 0
          ? ' — run tools/UxmlLayoutDump.cs to produce it (see docs/accuracy.md)'
          : ''),
    );
    expect(present.length).toBeGreaterThanOrEqual(0);
  });

  // The excuse list has to keep describing reality. A name Unity stopped
  // producing, or one this renderer started producing, is an entry that now
  // silently excuses nothing — or worse, excuses something real.
  it('only excuses parts Unity produces and we do not', () => {
    const inUnity = new Set<string>();
    for (const golden of coordinateCases) {
      const unity = readJson<UnityDump>(join(UNITY, `${golden.name}.json`));
      if (unity === null) continue;
      for (const key of Object.keys(unity.elements)) inUnity.add(baseName(key));
    }
    const stale = [...NOT_REPRODUCED].filter((n) => !inUnity.has(n));
    expect(stale, `no dump contains: ${stale.join(', ')}`).toEqual([]);

    // What we do build under one of these names is compared, not excused (compare() skips a
    // name only when our output lacks it). The scrollers themselves stay unbuilt: no ScrollView
    // case produces them.
    const nowProduced = measured
      .filter((golden) => golden.uxml.includes('ScrollView'))
      .flatMap((golden) => Object.keys(runCase(golden).elements).filter((n) => NOT_REPRODUCED.has(baseName(n))));
    expect(
      [...new Set(nowProduced)],
      'a ScrollView case builds a scroller part now: compare it, do not excuse it',
    ).toEqual([]);
  });

  /**
   * Purpose: the three headline numbers (docs/accuracy.md's "대외 유일 숫자"
   * table and its "현재 상태" snapshot), computed from a live run instead of
   * copied from memory — this is what the per-case tests below check
   * one-by-one, aggregated.
   */
  function computeAccuracy(): {
    matchingValues: number;
    comparedValues: number;
    fullyMatchingCases: number;
    presentCases: number;
  } {
    let comparedValues = 0;
    let matchingValues = 0;
    let fullyMatchingCases = 0;
    let presentCases = 0;

    for (const golden of coordinateCases) {
      const unity = readJson<UnityDump>(join(UNITY, `${golden.name}.json`));
      if (unity === null) continue;
      presentCases++;

      const ours = runCase(golden, unity.panel);
      const { compared, mismatches } = compareGeometry(ours.elements, unity.elements);
      comparedValues += compared;
      matchingValues += compared - mismatches.length;
      if (mismatches.length === 0) fullyMatchingCases++;
    }

    return { matchingValues, comparedValues, fullyMatchingCases, presentCases };
  }

  /**
   * The runtime theme's figure (0.7.0): the same comparison against Unity's runtime
   * panel, tests/golden/unity-runtime/ (runtime.test.ts holds what is left). A separate
   * set, never added to the editor figure.
   */
  function computeRuntimeAccuracy(): { matchingValues: number; comparedValues: number } {
    let comparedValues = 0;
    let matchingValues = 0;
    for (const golden of coordinateCases) {
      const unity = readJson<UnityDump>(join(HERE, 'unity-runtime', `${golden.name}.json`));
      if (unity === null) continue;
      const ours = runCase(golden, unity.panel, 'runtime-6.3');
      const { compared, mismatches } = compareGeometry(ours.elements, unity.elements);
      comparedValues += compared;
      matchingValues += compared - mismatches.length;
    }
    return { matchingValues, comparedValues };
  }

  /**
   * The Unity 6.7 runtime panel (6000.7.0f1, `tests/layout/unity/6000.7.0f1/runtime-geometry.json`),
   * scored as `runtime-versions.test.ts` scores it. The public headline since 2026-12-13 (owner
   * decision: the reference version is 6.7, so README's first figure is 6.7; 6.3 stays a regression row).
   */
  function computeRuntime67Accuracy(): { matchingValues: number; comparedValues: number } {
    const geometry = JSON.parse(readFileSync(join(HERE, '..', 'layout', 'unity', '6000.7.0f1', 'runtime-geometry.json'), 'utf8')) as Record<string, PanelDumpFile>;
    let comparedValues = 0;
    let matchingValues = 0;
    for (const golden of CASES) {
      if (golden.measuresText || golden.measuresResources) continue;
      const unity = panelToGolden(geometry[golden.name]!);
      const { compared, mismatches } = compareGeometry(runCase(golden, unity.panel, 'runtime').elements, unity.elements);
      comparedValues += compared;
      matchingValues += compared - mismatches.length;
    }
    return { matchingValues, comparedValues };
  }

  /**
   * Extracts every markdown table row containing all of `words`, and reads
   * the first `N / M` fraction on that row.
   *
   * Deliberately format-tolerant rather than tied to one table's column
   * order: docs/accuracy.md states each of these three numbers twice, in two
   * tables with the number and the label in opposite column order, and both
   * must stay honest. Restricted to lines starting with `|` so prose that
   * happens to mention the same words (there is exactly one such paragraph,
   * about a past mis-citation) is never mistaken for a data row.
   */
  function fractionsInRowsContaining(text: string, words: string[], exclude: string[] = []): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    for (const rawLine of text.split('\n')) {
      const line = rawLine.trim();
      if (!line.startsWith('|')) continue;
      if (!words.every((w) => line.includes(w))) continue;
      if (exclude.some((w) => line.includes(w))) continue;
      const m = /(\d+)\s*\/\s*(\d+)/.exec(line);
      if (m !== null) out.push([Number(m[1]), Number(m[2])]);
    }
    return out;
  }

  // This is the guard against the mistake docs/accuracy.md itself records
  // happening twice already (18/18, then 31/31, both cited as accuracy
  // instead of coverage) — except here the failure mode is the opposite one:
  // the doc going stale after the case set grows, which is exactly what
  // produced this test. A number this test cannot find in the doc is a
  // format change the parser missed, and must fail, not pass by default.
  it('matches the figures published in docs/accuracy.md', () => {
    const stats = computeAccuracy();
    const baselinePresent = measured.filter((c) =>
      existsSync(join(UNITY, `${c.name}.json`)),
    ).length;
    const doc = readFileSync(ACCURACY_DOC, 'utf8');

    const checks: Array<{ label: string; words: string[]; expected: [number, number] }> = [
      {
        label: '값 일치 (value match)',
        words: ['값', '일치'],
        expected: [stats.matchingValues, stats.comparedValues],
      },
      {
        label: '케이스 일치 (case match)',
        words: ['케이스', '일치'],
        expected: [stats.fullyMatchingCases, stats.presentCases],
      },
      {
        label: '기준값 확보 (baseline coverage)',
        words: ['기준값', '확보'],
        expected: [baselinePresent, measured.length],
      },
    ];

    // 0.7.0: the runtime set has its own row; the editor rows must not pick it up.
    const runtime = computeRuntimeAccuracy();
    const rt = fractionsInRowsContaining(doc, ['런타임', '값', '일치']);
    expect(rt.length, 'docs/accuracy.md has no runtime "런타임 값 일치" row').toBeGreaterThan(0);
    for (const fraction of rt) expect(fraction, 'docs/accuracy.md runtime row is stale').toEqual([runtime.matchingValues, runtime.comparedValues]);
    // 0.9.0: the 6.7 headline row.
    const runtime67 = computeRuntime67Accuracy();
    const rt67 = fractionsInRowsContaining(doc, ['6000.7.0f1', '좌표', '일치']);
    expect(rt67.length, 'docs/accuracy.md has no 6.7 "6000.7.0f1 좌표 일치" row').toBeGreaterThan(0);
    for (const fraction of rt67) expect(fraction, 'docs/accuracy.md 6.7 row is stale').toEqual([runtime67.matchingValues, runtime67.comparedValues]);

    for (const { label, words, expected } of checks) {
      const found = fractionsInRowsContaining(doc, words, ['런타임']);
      expect(found.length, `docs/accuracy.md has no "${label}" row — update the doc or the parser`).toBeGreaterThan(0);
      for (const fraction of found) {
        expect(fraction, `docs/accuracy.md's "${label}" row is stale`).toEqual(expected);
      }
    }
  });

  /**
   * Purpose: the same guard for every other place a headline number is
   * printed — the English accuracy page and every README (user decision
   * 2026-10-16: README carries the numbers, so a test must hold them).
   * Pinned expectations: do not edit the expectations to match an
   * implementation.
   *
   * 0.9.0 (decision 2026-12-13, fixed-test change approved by the owner): the first
   * figure is the Unity 6.7 runtime panel, on one line that names PanelSettings and
   * 6000.7.0f1. The 6.3 runtime line below is now optional; if present it is still held.
   *
   * README convention, the only one this parser accepts: the runtime-theme
   * coordinate figure sits on a line that names both PanelSettings and
   * 6000.3.25f1, and comes first (decision 2026-10-17: the default theme's figure
   * leads); the editor-theme coordinate figure on a line that names 6000.0.40f1;
   * the text figures (lines, height, width, in that order) on a line that names
   * 6000.3.25f1. Any other fraction in a README is a number nothing checks, and fails.
   * 0.7.0 (decision 2026-10-20: the runtime text figures first, the editor's second):
   * the runtime-panel text figures (lines, height, width, boundary lines) on a line
   * that names both 6000.0.40f1 and 6000.3.25f1, not PanelSettings, and carries more
   * than one fraction (the editor coordinate line names both too, with one), held to
   * results.json's runtime set, the same on both versions; then the editor's text
   * figures on a line that names 6000.3.25f1 only, with its boundary lines last.
   */
  it('matches the figures published in docs/accuracy.en.md and all four READMEs', () => {
    const stats = computeAccuracy();
    const baselinePresent = measured.filter((c) => existsSync(join(UNITY, `${c.name}.json`))).length;
    const root = join(HERE, '..', '..');
    const read = (name: string) => readFileSync(join(root, name), 'utf8');

    const en = read('docs/accuracy.en.md');
    const runtime = computeRuntimeAccuracy();
    const rtEn = fractionsInRowsContaining(en, ['Runtime', 'values', 'matching']);
    expect(rtEn.length, 'docs/accuracy.en.md has no "Runtime values matching" row').toBeGreaterThan(0);
    for (const fraction of rtEn) expect(fraction, 'docs/accuracy.en.md runtime row').toEqual([runtime.matchingValues, runtime.comparedValues]);
    const runtime67 = computeRuntime67Accuracy();
    const rt67En = fractionsInRowsContaining(en, ['6000.7.0f1', 'coordinates', 'matching']);
    expect(rt67En.length, 'docs/accuracy.en.md has no 6.7 "6000.7.0f1 coordinates matching" row').toBeGreaterThan(0);
    for (const fraction of rt67En) expect(fraction, 'docs/accuracy.en.md 6.7 row').toEqual([runtime67.matchingValues, runtime67.comparedValues]);
    for (const { words, expected } of [
      { words: ['Values', 'matching'], expected: [stats.matchingValues, stats.comparedValues] },
      { words: ['Cases', 'matching'], expected: [stats.fullyMatchingCases, stats.presentCases] },
      { words: ['ground truth', 'available'], expected: [baselinePresent, measured.length] },
    ]) {
      const found = fractionsInRowsContaining(en, words, ['Runtime']);
      expect(found.length, `docs/accuracy.en.md has no "${words.join(' ')}" row`).toBeGreaterThan(0);
      for (const fraction of found) expect(fraction, `docs/accuracy.en.md "${words.join(' ')}"`).toEqual(expected);
    }

    // The text cohort's own output; `pnpm test:text` rewrites it and holds
    // docs/accuracy.md to it, so a README that agrees with it agrees with both.
    const cohort = JSON.parse(read('tests/text-cohort/results.json')) as {
      summary: Record<string, { lines: string; height: string; width: string; boundaryLines: string }>;
    };
    const t63 = cohort.summary['6000.3.25f1']!;
    const textFigures = [t63.lines, t63.height, t63.width].map((s) => s.split('/').map(Number));
    const cohortRuntime = (JSON.parse(read('tests/text-cohort/results.json')) as { runtime: typeof cohort }).runtime.summary;
    const runtimeText = (v: string) => {
      const r = cohortRuntime[v]!;
      return [r.lines, r.height, r.width, r.boundaryLines].map((s) => s.split('/').map(Number));
    };
    expect(runtimeText('6000.0.40f1'), 'runtime text figures are the same on both versions').toEqual(runtimeText('6000.3.25f1'));
    const row = (v: string) => {
      const s = cohort.summary[v]!;
      return `| ${v} | ${s.lines} | ${s.height} | ${s.width} | ${s.boundaryLines} |`;
    };
    for (const v of ['6000.0.40f1', '6000.3.25f1']) expect(en, `docs/accuracy.en.md text cohort row ${v}`).toContain(row(v));

    const FRACTION = /(\d+)\s*\/\s*(\d+)/g;
    // Every translation carries the same figures, so each is held the same way
    // (2026-10-16: Japanese and Simplified Chinese added), and each names all
    // the others at the top.
    const READMES = ['README.md', 'README.ko.md', 'README.ja.md', 'README.zh-CN.md'] as const;
    for (const name of READMES) {
      const text = read(name);
      for (const other of READMES.filter((r) => r !== name)) {
        expect(text.split('\n').slice(0, 5).join('\n'), `${name} links to ${other} at the top`).toContain(`/${other})`);
      }
      let coordinateLines = 0;
      let textLines = 0;
      let runtimeLines = 0;
      let runtime67Lines = 0;
      let runtimeTextLines = 0;
      for (const line of text.split('\n')) {
        const fractions = [...line.matchAll(FRACTION)].map((m) => [Number(m[1]), Number(m[2])]);
        if (fractions.length === 0) continue;
        if (!line.includes('PanelSettings') && line.includes('6000.0.40f1') && line.includes('6000.3.25f1') && fractions.length > 1) {
          runtimeTextLines++;
          expect(textLines, `${name}: the runtime text line comes before the editor text line`).toBe(0);
          expect(fractions, `${name}: ${line.trim()}`).toEqual(runtimeText('6000.3.25f1'));
        } else if (line.includes('PanelSettings') && line.includes('6000.7.0f1')) {
          // 0.9.0 (decision 2026-12-13): the 6.7 runtime figure leads.
          runtime67Lines++;
          expect(runtimeLines + coordinateLines, `${name}: the 6.7 runtime line comes first`).toBe(0);
          expect(fractions, `${name}: ${line.trim()}`).toEqual([[runtime67.matchingValues, runtime67.comparedValues]]);
        } else if (line.includes('PanelSettings') && line.includes('6000.3.25f1')) {
          runtimeLines++;
          expect(coordinateLines, `${name}: the runtime line comes before the editor line`).toBe(0);
          expect(fractions, `${name}: ${line.trim()}`).toEqual([[runtime.matchingValues, runtime.comparedValues]]);
        } else if (line.includes('6000.0.40f1')) {
          coordinateLines++;
          expect(fractions, `${name}: ${line.trim()}`).toEqual([[stats.matchingValues, stats.comparedValues]]);
        } else if (line.includes('6000.3.25f1')) {
          textLines++;
          expect(fractions, `${name}: ${line.trim()}`).toEqual([...textFigures, t63.boundaryLines.split('/').map(Number)]);
        } else {
          expect.fail(`${name} has a fraction no test holds: ${line.trim()}`);
        }
      }
      expect(runtime67Lines, `${name}: 6.7 runtime coordinate figure (a line naming PanelSettings and 6000.7.0f1)`).toBe(1);
      expect(coordinateLines, `${name}: coordinate figure (a line naming 6000.0.40f1)`).toBeGreaterThan(0);
      expect(textLines, `${name}: text figures (a line naming 6000.3.25f1)`).toBeGreaterThan(0);
      expect(runtimeTextLines, `${name}: runtime text figures (a line naming 6000.0.40f1 and 6000.3.25f1)`).toBeGreaterThan(0);
      // npm shows the README without docs/, so a relative link breaks there.
      expect(text, `${name}: relative link into the repository`).not.toMatch(/\]\((?!https?:|#|mailto:)[^)]*\)/);
    }
  });

  /**
   * docs/accuracy.md's "이 수치가 덮는 컨트롤" table, mirrored here so it
   * cannot silently drift the way it already had once. Classification order
   * only matters if a case matches more than one tag — checked directly
   * (see the same section in the doc): only `inventory` does, and it is
   * pulled out first by name, so order is otherwise inert.
   */
  function computeControlCoverage(): Record<
    'VisualElement only' | 'Label' | 'Button' | 'ScrollView' | 'screen',
    number
  > {
    const counts = { 'VisualElement only': 0, Label: 0, Button: 0, ScrollView: 0, screen: 0 };
    for (const golden of coordinateCases) {
      // The representative screens: inventory (S1) and the 0.7.0 settings screen, two variants (bundle G).
      if (golden.name === 'inventory' || golden.name === 'settings' || golden.name === 'settings-ko') counts.screen++;
      else if (/<ui:ScrollView/.test(golden.uxml)) counts.ScrollView++;
      else if (/<ui:Button/.test(golden.uxml)) counts.Button++;
      else if (/<ui:Label/.test(golden.uxml)) counts.Label++;
      else counts['VisualElement only']++;
    }
    return counts;
  }

  /** Extracts every markdown table row containing all of `words`, and reads the first integer on it. */
  function leadingCountInRowsContaining(text: string, words: string[]): number[] {
    const out: number[] = [];
    for (const rawLine of text.split('\n')) {
      const line = rawLine.trim();
      if (!line.startsWith('|')) continue;
      if (!words.every((w) => line.includes(w))) continue;
      const m = /(\d+)/.exec(line);
      if (m !== null) out.push(Number(m[1]));
    }
    return out;
  }

  it('matches the control-coverage table published in docs/accuracy.md', () => {
    const counts = computeControlCoverage();
    const doc = readFileSync(ACCURACY_DOC, 'utf8');

    const checks: Array<{ label: string; words: string[]; expected: number }> = [
      { label: 'VisualElement only', words: ['`VisualElement`', '만'], expected: counts['VisualElement only'] },
      { label: 'Label', words: ['`Label`', '포함'], expected: counts['Label'] },
      { label: 'Button', words: ['`Button`', '포함'], expected: counts['Button'] },
      { label: 'ScrollView', words: ['`ScrollView`', '포함'], expected: counts['ScrollView'] },
      { label: 'representative screen', words: ['대표', '화면'], expected: counts['screen'] },
    ];

    for (const { label, words, expected } of checks) {
      const found = leadingCountInRowsContaining(doc, words);
      expect(found.length, `docs/accuracy.md has no "${label}" row — update the doc or the parser`).toBeGreaterThan(0);
      for (const count of found) {
        expect(count, `docs/accuracy.md's "${label}" row is stale`).toBe(expected);
      }
    }
  });

  it('records Unity resource() resolution separately from coordinate accuracy', () => {
    const unity = readJson<UnityDump>(join(UNITY, 'resource-resolution.json'));
    expect(unity?.resources).toEqual({
      'resource-probe-root': {
        hasResolvedBackground: true,
        type: 'Sprite',
        name: 'resource-root_0',
        assetPath: 'Assets/Resources/resource-root.png',
      },
      'resource-probe-nested': {
        hasResolvedBackground: true,
        type: 'Sprite',
        name: 'resource-nested_0',
        assetPath: 'Assets/Sub/Resources/resource-nested.png',
      },
      'resource-probe-extensionless': {
        hasResolvedBackground: true,
        type: 'Sprite',
        name: 'resource-extension_0',
        assetPath: 'Assets/Resources/resource-extension.png',
      },
      'resource-probe-extensionful': {
        hasResolvedBackground: true,
        type: 'Sprite',
        name: 'resource-extension_0',
        assetPath: 'Assets/Resources/resource-extension.png',
      },
      'resource-probe-duplicate': {
        hasResolvedBackground: true,
        type: 'Sprite',
        name: 'resource-duplicate_0',
        assetPath: 'Assets/Resources/resource-duplicate.png',
      },
      'resource-probe-outside': {
        hasResolvedBackground: true,
        type: 'Texture2D',
        name: 'd_console.warnicon',
        assetPath: 'Library/unity editor resources',
      },
      'resource-probe-builtin': {
        hasResolvedBackground: true,
        type: 'Texture2D',
        name: 'console.warnicon',
        assetPath: 'Library/unity editor resources',
      },
    });
  });

  for (const golden of coordinateCases) {
    const path = join(UNITY, `${golden.name}.json`);
    const unity = readJson<UnityDump>(path);

    it.skipIf(unity === null)(`${golden.name} — ${golden.question}`, () => {
      // Laid out at Unity's own panel size, so a percentage or a stretch is
      // compared against the same containing block rather than a guess at it.
      const ours = runCase(golden, unity!.panel);
      const { mismatches } = compareGeometry(ours.elements, unity!.elements);
      const known = KNOWN_DIVERGENCES.filter((k) => k.case === golden.name);

      const unexpected = mismatches.filter(
        (m) => !known.some((k) => k.element === m.element && k.field === m.field),
      );
      expect(
        unexpected,
        unexpected
          .map((m) => `${m.element}.${m.field}: ours ${m.ours}, Unity ${m.unity}`)
          .join('\n'),
      ).toEqual([]);

      // And the other direction: a known divergence that stopped happening is
      // news, not something to leave sitting in the list.
      const stale = known.filter(
        (k) => !mismatches.some((m) => m.element === k.element && m.field === k.field),
      );
      expect(
        stale,
        stale
          .map((k) => `${k.element}.${k.field} now matches; remove it from KNOWN_DIVERGENCES`)
          .join('\n'),
      ).toEqual([]);
    });
  }
});
