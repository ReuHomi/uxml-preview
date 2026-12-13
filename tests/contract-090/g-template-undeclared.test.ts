// @vitest-environment node

/**
 * G follow-up (0.9.0): an Instance whose template has no <Template> declaration.
 *
 * Written BEFORE the change (verification rule 3). Do not edit the expectations to match
 * the implementation.
 *
 * Source: tests/layout/unity/6000.7.0f1/m2/g-template-undeclared.json, from
 * probes-0.9.0/g-template-undeclared.uxml (runtime theme, 400x300, PanelDump r4).
 * Unity console, at import: `(6,4): Semantic - Unknown template name 'Nowhere'`.
 * The dump has only stage (0 0 400 0) and canary: the Instance is dropped with its child.
 * No TemplateContainer, no "Unknown Template" Label. A `<Template path=...>` declaration
 * is different: it keeps a TemplateContainer with the Label (g-template-slots.test.ts).
 */

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

import { expandTemplates, loadLayoutEngine, parse, serialize } from '../../src/index';
import type { ElementNode } from '../../src/model/types';
import { runCase } from '../golden/harness';

const PROBE = 'tests/layout/unity/probes-0.9.0/g-template-undeclared.uxml';
const uxml = readFileSync(PROBE, 'utf8');
const dump = JSON.parse(readFileSync('tests/layout/unity/6000.7.0f1/m2/g-template-undeclared.json', 'utf8')) as {
  elements: Array<{ name: string; type: string; x: number; y: number; w: number; h: number }>;
};

const nameOf = (n: ElementNode): string | undefined => n.attributes.find((a) => a.name === 'name')?.value;

beforeAll(async () => {
  await loadLayoutEngine();
});

describe('G: an undeclared template (6000.7.0f1 dump)', () => {
  it('the dump has stage and canary only', () => {
    expect(dump.elements.map((e) => e.name)).toEqual(['stage', 'canary']);
  });

  it('drops the Instance and its child from the expanded tree', () => {
    const result = expandTemplates(parse(uxml, ''));
    let stage: ElementNode | undefined;
    const find = (n: ElementNode): void => { if (nameOf(n) === 'stage') stage = n; n.children.forEach(find); };
    find(result.document.root);
    expect(stage!.children).toEqual([]);
    expect(result.warnings.some((w) => w.kind === 'template-not-declared' && w.message.includes('Nowhere'))).toBe(true);
  });

  it('lays out stage with no height, as Unity does', () => {
    const ours = runCase({ name: 'g-template-undeclared', question: '', uxml, uss: '' }, { width: 400, height: 300 }, 'runtime');
    const u = dump.elements.find((e) => e.name === 'stage')!;
    expect([ours.elements['stage']!.width, ours.elements['stage']!.height]).toEqual([u.w, u.h]);
    expect(ours.elements['u-none']).toBeUndefined();
    expect(ours.elements['u-child']).toBeUndefined();
  });

  it('keeps the source untouched on a round trip', () => {
    const doc = parse(uxml, '');
    expandTemplates(doc);
    expect(serialize(doc).uxml).toBe(uxml);
  });
});
