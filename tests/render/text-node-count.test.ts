/**
 * #50: a Standard text whose font has extra leading is moved up as a whole, not one element per
 * character. The offsets are the painter's own arithmetic; the real-browser text cohort checks the picture.
 * @vitest-environment jsdom
 */
import { beforeAll, describe, expect, it } from 'vitest';

import { NODE_ATTRIBUTE, loadLayoutEngine, parse, render } from '../../src/index';
import type { Theme } from '../../src/controls/theme';

beforeAll(loadLayoutEngine);

const TEXT = 'A long line of dialogue, written only to count elements.';

async function paint(text: string, theme: Theme, style: string): Promise<HTMLElement> {
  const container = document.createElement('div');
  const doc = parse(`<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:Label name="t" text="${text}" style="-unity-text-generator: standard; ${style}" /></ui:UXML>`);
  await render(doc, container, { theme, size: { width: 400, height: 300 } });
  return [...container.querySelectorAll<HTMLElement>(`[${NODE_ATTRIBUTE}]`)].at(-1)!;
}
const shifted = (el: HTMLElement): HTMLElement[] =>
  [...el.querySelectorAll<HTMLElement>('span')].filter((s) => s.style.position === 'relative');

describe('elements for a Standard text with leading', () => {
  it('runtime: one shifted run, with the shift that each character had', async () => {
    const runs = shifted(await paint(TEXT, 'runtime', 'font-size: 20px;'));
    expect(runs.map((s) => s.textContent)).toEqual([TEXT]);
    expect(Number.parseFloat(runs[0]!.style.top)).toBeLessThan(-0.1);
    // A run can form a ligature that single characters could not. Standard draws none.
    expect(runs[0]!.style.fontVariantLigatures).toBe('none');
  });

  it('runtime with letter-spacing: the last character is apart and has no spacing', async () => {
    const runs = shifted(await paint(TEXT, 'runtime', 'font-size: 20px; letter-spacing: 3px;'));
    expect(runs.map((s) => s.textContent)).toEqual([TEXT.slice(0, -1), '.']);
    expect(runs.map((s) => s.style.letterSpacing)).toEqual(['', '0px']);
    expect(runs[0]!.style.top).toBe(runs[1]!.style.top);
  });

  it('runtime: one shifted run per paragraph', async () => {
    const runs = shifted(await paint('first&#10;second', 'runtime', 'font-size: 20px;'));
    expect(runs.map((s) => s.textContent)).toEqual(['first', 'second']);
  });

  it.each([14, 18, 20, 24, 36])('editor at %ipx: a leading of rounding size moves nothing', async (px) => {
    const label = await paint(TEXT, 'editor', `font-size: ${px}px;`);
    expect(shifted(label)).toEqual([]);
    expect(label.querySelectorAll('span, div').length).toBe(0);
  });
});
