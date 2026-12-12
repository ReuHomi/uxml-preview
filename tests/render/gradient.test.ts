// @vitest-environment node

/**
 * P (0.9.0): background-image: linear-gradient(), a valid value from Unity 6.7.
 *
 * Expectations come from the Unity 6.7 manual, "Set background images"
 * (https://docs.unity.com/en-us/engine/6000.7/manual/uitoolkits/uielements/uie-uss/properties/uib-styling-ui-backgrounds,
 * read 2026-12-12):
 *   - the grammar "follows the CSS linear-gradient function";
 *   - direction: an angle (45deg, 1turn, 0.5rad, 200grad) or `to <side-or-corner>`;
 *   - a stop is a color with an optional position, `%` or a length (`10px`);
 *     stops without a position are spread between the first and last;
 *   - "Up to four color stops are supported per gradient."
 * The page does not say what Unity does with five stops, with two positions on
 * one stop or a color hint, or which box the gradient fills. Those cases are
 * NOT measured: the judgment case is tests/layout/unity/probes-0.9.0/gradient.uxml,
 * judged by the M2 screenshots (colors are not in a coordinate dump).
 *
 * 6000.0.40f1 and 6000.3.25f1 draw a warning icon for linear-gradient()
 * (measured 2026-10-15, tests/contract-060/value-judgements.test.ts). That
 * fact stays as a version-dependent warning.
 *
 * Written before the implementation (verification rule 3).
 * Do not edit the expectations to match an implementation.
 */

import { describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';
import { toCss } from '../../src/render/css-map';
import type { Warning } from '../../src/model/types';

function draw(value: string, extra = ''): { css: Record<string, string>; warnings: Warning[] } {
  const doc = parse(
    '<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:VisualElement name="a" /></ui:UXML>',
    `#a { width: 40px; height: 20px; background-image: ${value}; ${extra} }`,
  );
  const node = doc.root.children[0]!;
  const style = resolveStyles(doc).styles.get(node.id)!;
  const { declarations, warnings } = toCss(style, node.id);
  return {
    css: declarations,
    warnings: warnings.filter((w) => w.subject?.kind === 'property' && w.subject.property === 'background-image'),
  };
}

describe('linear-gradient() forms the Unity 6.7 manual lists', () => {
  const VALID = [
    'linear-gradient(to bottom, red, blue)',
    'linear-gradient(to bottom right, red, blue)',
    'linear-gradient(45deg, red, blue)',
    'linear-gradient(1turn, red, blue)',
    'linear-gradient(0.5rad, red, blue)',
    'linear-gradient(200grad, red, blue)',
    'linear-gradient(red, blue)',
    'linear-gradient(90deg, red 10%, blue 20px)',
    'linear-gradient(90deg, #ff0000, rgba(0, 0, 255, 0.5) 50%, rgb(0, 255, 0))',
    'linear-gradient(0deg, red, yellow, green, blue)',
  ];

  for (const value of VALID) {
    it(`draws ${value} as the same CSS gradient`, () => {
      const r = draw(value);
      expect(r.css['background-image']).toBe(value);
    });
  }

  it('keeps the 6.0/6.3 warning icon as a version-dependent warning, not as not-uss', () => {
    const r = draw('linear-gradient(red, blue)');
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]!.reason).toBe('version-dependent');
    expect(r.warnings[0]!.message).toMatch(/6\.7/);
    expect(r.warnings[0]!.message).toMatch(/icon/i);
    expect(r.warnings.filter((w) => w.reason === 'not-uss')).toEqual([]);
  });

  it('does not ask the host for an asset', () => {
    let asked = 0;
    const doc = parse(
      '<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:VisualElement name="a" /></ui:UXML>',
      '#a { background-image: linear-gradient(red, blue); }',
    );
    const node = doc.root.children[0]!;
    const { warnings } = toCss(resolveStyles(doc).styles.get(node.id)!, node.id, {
      resolveAsset: () => { asked++; return null; },
    });
    expect(asked).toBe(0);
    expect(warnings.filter((w) => w.kind === 'asset-unresolved')).toEqual([]);
  });

  it('normalizes whitespace but not the value', () => {
    const r = draw('linear-gradient( to   top ,red 0% ,  blue )');
    expect(r.css['background-image']).toBe('linear-gradient(to top, red 0%, blue)');
  });
});

describe('beyond the manual: warned, never silent', () => {
  // Replaced 2026-12-12 under the M2 decision ("확실한 4개 지금 반영"): the first version
  // drew all five on an assumption; m2/gradient-five.json shows Unity keeps the first four.
  it('a fifth stop is dropped and warned, as Unity 6000.7.0f1 does (m2/gradient-five.json)', () => {
    const value = 'linear-gradient(90deg, red, yellow, green, blue, black)';
    const r = draw(value);
    // Replaced 2026-12-12 with the dump's computed style (owner's decision card): Unity places
    // all five stops first, then keeps four. Was 'linear-gradient(90deg, red, yellow, green, blue)'.
    expect(r.css['background-image']).toBe('linear-gradient(90deg, red 0%, yellow 25%, green 50%, blue 75%)');
    const over = r.warnings.filter((w) => w.reason === 'invalid-value');
    expect(over).toHaveLength(1);
    expect(over[0]!.message).toMatch(/four/);
  });

  const UNREADABLE = [
    'linear-gradient(red)', // one stop is not a gradient
    'linear-gradient(red, 30%, blue)', // color hint: not in the manual
    'linear-gradient(red 10% 20%, blue)', // two positions: not in the manual
    'linear-gradient(90deg, red 2em, blue)', // em is not a USS unit
    'linear-gradient(to middle, red, blue)', // not a side or corner
    'linear-gradient(45, red, blue)', // an angle needs a unit
    'repeating-linear-gradient(red, blue 10px)', // not in the manual
  ];
  for (const value of UNREADABLE) {
    it(`does not draw ${value} and warns invalid-value`, () => {
      const r = draw(value);
      expect(r.css['background-image']).toBeUndefined();
      expect(r.warnings.map((w) => w.reason)).toEqual(['invalid-value']);
    });
  }

  // Replaced 2026-12-12 (owner's decision card, X2): was "stays undrawn until X2"
  // (background-image undefined, reasons ['not-rendered']). Unity 6000.7.0f1 draws it
  // (m2/gradient-radial.json); tests/contract-090/x2-radial.test.ts holds the details.
  it('radial-gradient() is drawn from X2, and is not called not-uss', () => {
    const r = draw('radial-gradient(ellipse at center, white, black)');
    expect(r.css['background-image']).toBe('radial-gradient(ellipse at center, white, black)');
    expect(r.warnings.map((w) => w.reason)).toEqual(['version-dependent']);
  });
});

describe('the box it fills (assumption, judged by the M2 screenshot)', () => {
  it('fills the border box once, without repeating into the border', () => {
    // ASSUMPTION: Unity paints a background over the whole element rect, under
    // the border. Not in the manual; probes-0.9.0/gradient.uxml #gr-border judges it.
    const r = draw('linear-gradient(red, blue)', 'border-width: 4px;');
    expect(r.css['background-origin']).toBe('border-box');
    expect(r.css['background-repeat']).toBe('no-repeat');
  });
});
