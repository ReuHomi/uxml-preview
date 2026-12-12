/**
 * 0.9.0 M2 follow-up: which positions the four kept stops get.
 * Source: Unity 6000.7.0f1, tests/layout/unity/6000.7.0f1/m2/gradient-five.json, dumped 2026-12-12:
 * for `linear-gradient(90deg, red, yellow, green, blue, black)` Unity's computed style is
 * `linear-gradient(90deg, red 0%, yellow 25%, green 50%, blue 75%)` and the centre pixel is (1,248,7).
 * So Unity places all five stops first (CSS rule: first 0%, last 100%, the rest evenly between)
 * and then drops the fifth. Defect in 71ecb55: the four were re-spread to 0/33/67/100%.
 * Written before the change (verification rule 3).
 * Pinned expectations: do not edit the expectations to match an implementation.
 */
import { describe, expect, it } from 'vitest';

import { readGradient } from '../../src/render/css-map';

describe('gradient-five: positions come from all stops, then the fifth is dropped', () => {
  it('matches the computed style in gradient-five.json', () => {
    expect(readGradient('linear-gradient(90deg, red, yellow, green, blue, black)'))
      .toEqual({ kind: 'linear', css: 'linear-gradient(90deg, red 0%, yellow 25%, green 50%, blue 75%)', stops: 5 });
  });
  it('without a direction the first four are kept the same way', () => {
    expect(readGradient('linear-gradient(red, yellow, green, blue, black)'))
      .toEqual({ kind: 'linear', css: 'linear-gradient(red 0%, yellow 25%, green 50%, blue 75%)', stops: 5 });
  });
  it('written % positions are kept; missing ones are spread between them (CSS rule)', () => {
    expect(readGradient('linear-gradient(90deg, red, yellow 10%, green, blue, black 70%, white)'))
      .toEqual({ kind: 'linear', css: 'linear-gradient(90deg, red 0%, yellow 10%, green 30%, blue 50%)', stops: 6 });
  });
  it('four or fewer stops are drawn as written', () => {
    expect(readGradient('linear-gradient(90deg, red, yellow, green, blue)'))
      .toEqual({ kind: 'linear', css: 'linear-gradient(90deg, red, yellow, green, blue)', stops: 4 });
  });
});
