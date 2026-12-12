/**
 * PR #29 review (ReuHomi, 2026-12-12): a gradient stop with a color that is not a color.
 * Sources:
 *   - Review, reproduced in Chrome at 8e0f117: `linear-gradient(red, bleu)` and
 *     `linear-gradient(rgb(bad), blue)` compute `background-image: none`; the preview reported
 *     only `version-dependent`.
 *   - Unity 6.7 manual "USS color keywords" (148 names, transparent included):
 *     https://docs.unity.com/en-us/engine/6000.7/manual/uitoolkits/uielements/uie-uss/properties/color-keywords
 *   - Hex and rgb()/rgba() forms: the color grammar the P commit already accepted (98b5474);
 *     rgb() takes three numbers and rgba() four.
 * What Unity draws for such a gradient is not measured. The preview does not draw it and warns.
 * Written before the change (verification rule 3).
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';
import type { Warning } from '../../src/index';
import { toCss } from '../../src/render/css-map';

function draw(value: string): { css: Record<string, string>; warnings: Warning[] } {
  const doc = parse('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:VisualElement name="a" /></ui:UXML>',
    `#a { width: 40px; height: 20px; background-image: ${value}; }`);
  const node = doc.root.children[0]!;
  const { declarations, warnings } = toCss(resolveStyles(doc).styles.get(node.id)!, node.id);
  return { css: declarations, warnings: warnings.filter(w => w.subject?.kind === 'property' && w.subject.property === 'background-image') };
}

describe('gradient stop colors are checked', () => {
  for (const value of ['linear-gradient(red, bleu)', 'linear-gradient(rgb(bad), blue)', 'linear-gradient(rgb(1, 2), blue)',
    'linear-gradient(rgba(1, 2, 3), blue)', 'linear-gradient(#12345, blue)']) {
    it(`${value} is not drawn and is invalid-value`, () => {
      const r = draw(value);
      expect(r.css['background-image']).toBeUndefined();
      expect(r.warnings.map(w => w.reason)).toContain('invalid-value');
    });
  }
  for (const value of ['linear-gradient(red, blue)', 'linear-gradient(transparent, rebeccapurple)',
    'linear-gradient(rgb(255, 0, 0), rgba(0, 0, 255, 0.5))', 'linear-gradient(#f00, #0000ff80)']) {
    it(`${value} is drawn`, () => {
      const r = draw(value);
      expect(r.css['background-image']).toBeDefined();
      expect(r.warnings.map(w => w.reason)).not.toContain('invalid-value');
    });
  }
});
