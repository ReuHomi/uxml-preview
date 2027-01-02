/**
 * The playground page itself: playground/index.html with playground/main.ts running on it.
 *
 * The helper tests in overhaul-090.test.ts stay green when the page passes the wrong value to
 * render() or forgets one, so these tests press the real controls and read the real page.
 * Each case is a defect that a review reproduced in a browser on 2027-01-02.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadLayoutEngine, parse, render } from '../../src/index';
import { EXAMPLES } from '../../playground/examples';
import { groupWarnings, inspectElement, relocateStart } from '../../playground/inspect';
import { decodeState, encodeState } from '../../playground/state';

const PAGE = readFileSync(join(__dirname, '../../playground/index.html'), 'utf8');
const BODY = /<body>([\s\S]*)<\/body>/.exec(PAGE)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');
const UI = '<ui:UXML xmlns:ui="UnityEngine.UIElements">\n';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`no #${id} on the page`);
  return el as T;
};
const text = (id: string): string => $(id).textContent!.replace(/\s+/g, ' ').trim();

async function openPage(hash = ''): Promise<void> {
  history.replaceState(null, '', `/${hash}`);
  document.body.innerHTML = BODY;
  vi.resetModules();
  await import('../../playground/main');
  await vi.waitFor(() => expect(text('meta')).not.toBe(''));
}

function choose(id: string, value: string): void {
  const el = $<HTMLSelectElement>(id);
  el.value = value;
  el.dispatchEvent(new Event('change'));
}

const openExample = (name: RegExp): void =>
  choose('preset', String(EXAMPLES.findIndex((e) => name.test(e.name))));

/** Types into an editor and waits for the page's own debounce. */
function type(id: string, value: string): void {
  const el = $<HTMLTextAreaElement>(id);
  el.value = value;
  el.dispatchEvent(new Event('input'));
  vi.advanceTimersByTime(200);
}

const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.tree-row')];
const selectedRow = (): number => rows().findIndex((r) => r.getAttribute('aria-pressed') === 'true');
const pill = (state: string): HTMLElement => document.querySelector<HTMLElement>(`.state-chip[data-state="${state}"]`)!;
const pressed = (el: HTMLElement): boolean => el.getAttribute('aria-pressed') === 'true';

beforeAll(async () => {
  await loadLayoutEngine();
  vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
});
beforeEach(async () => {
  await openPage();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the theme belongs to the example', () => {
  it('an example without its own theme opens in the runtime theme, whatever was open before', () => {
    openExample(/^Showcase: Composed template cards/);
    expect(text('meta')).toContain('editor');
    openExample(/^Representative screen/);
    expect(text('meta')).toContain('runtime');
    expect($('panel').dataset.theme).toBe('runtime');
    expect(pressed($('theme-runtime'))).toBe(true);
  });

  it('the theme button reaches the render', () => {
    $('theme-editor').click();
    expect($('panel').dataset.theme).toBe('editor');
  });
});

describe('a shared link opens the same picture', () => {
  it('keeps a state that was set for all elements', async () => {
    pill('disabled').click();
    $('share').click();
    const hash = window.location.hash;
    expect(decodeState(hash.slice(1))!.activeStates).toEqual(['disabled']);
    vi.useRealTimers();
    await openPage(hash);
    expect(pressed(pill('disabled'))).toBe(true);
  });

  it('ignores an activeStates value that is not a list of strings', () => {
    const raw = btoa(JSON.stringify({ uxml: '', uss: '', w: 1, h: 1, activeStates: [1] }));
    expect(decodeState(raw)).not.toHaveProperty('activeStates');
    const plain = encodeState({ uxml: '', uss: '', w: 1, h: 1, activeStates: [] });
    expect(atob(plain)).not.toContain('activeStates');
  });
});

describe('the selection follows its element through an edit', () => {
  const two = `${UI}<ui:Label name="a" text="A"/>\n<ui:Label name="b" text="B"/>\n</ui:UXML>`;

  beforeEach(() => {
    type('uxml', two);
    rows()[1]!.click();
    expect(text('select-tag')).toContain('Label#b');
  });

  it('when an element is added before it', () => {
    type('uxml', two.replace('<ui:Label name="a"', '<ui:Label name="new" text="N"/>\n<ui:Label name="a"'));
    expect(rows()).toHaveLength(3);
    expect(text('select-tag')).toContain('Label#b');
    expect(selectedRow()).toBe(2);
  });

  it('when the element itself is renamed', () => {
    type('uxml', two.replace('name="b"', 'name="bee"'));
    expect(text('select-tag')).toContain('Label#bee');
  });

  it('and ends when the element is deleted', () => {
    type('uxml', two.replace('<ui:Label name="b" text="B"/>\n', ''));
    expect(selectedRow()).toBe(-1);
    expect($('select-box').classList.contains('hidden')).toBe(true);
  });

  it('and ends when its element is deleted and another one takes its place in the tree', () => {
    type('uxml', two);
    if (selectedRow() !== 0) rows()[0]!.click();
    expect(text('select-tag')).toContain('Label#a');
    type('uxml', two.replace('<ui:Label name="a" text="A"/>\n', ''));
    expect(selectedRow()).toBe(-1);
  });

  it('in one of several template instances, and ends when the number of instances changes', () => {
    openExample(/^Showcase: Composed template cards/);
    const source = $<HTMLTextAreaElement>('uxml').value;
    const titles = (): number[] => rows().flatMap((r, i) => (r.textContent!.startsWith('Label#card-title') ? [i] : []));
    rows()[titles()[1]!]!.click();
    type('uxml', source.replace('Frontline defense unit', 'Frontline'));
    expect(titles().indexOf(selectedRow())).toBe(1);
    type('uxml', source.replace('<ui:Instance name="card-a"', '<ui:Instance name="card-0" template="Card" />\n<ui:Instance name="card-a"'));
    expect(titles()).toHaveLength(4);
    expect(selectedRow()).toBe(-1);
  });

  it('finds the same tag when the new text repeats the text around it', () => {
    const before = '<A n="1"/>\n<A n="2"/>';
    const after = '<A n="0"/>\n<A n="1"/>\n<A n="2"/>';
    expect(relocateStart(before, after, { start: 0, end: 10 })).toBe(11);
    expect(relocateStart(before, after, { start: 11, end: 21 })).toBe(22);
  });
});

describe('a state pill says which elements it reaches', () => {
  it('counts the elements when the target is not one element', () => {
    type('uxml', `${UI}<ui:Button text="A"/>\n<ui:Button text="B"/>\n<ui:Button name="c" text="C"/>\n</ui:UXML>`);
    rows()[0]!.click();
    expect(text('state-target')).toBe('target: Button (3 elements)');
    rows()[2]!.click();
    expect(text('state-target')).toBe('target: #c');
  });

  it('uses every class of an unnamed element, so fewer others are reached', () => {
    type('uxml', `${UI}<ui:Button class="nav on"/>\n<ui:Button class="nav"/>\n</ui:UXML>`);
    type('uss', '.nav:hover { background-color: rgb(255, 0, 0); }');
    rows()[0]!.click();
    expect(text('state-target')).toBe('target: Button.nav.on');
    pill('hover').click();
    const red = [...$('panel').querySelectorAll<HTMLElement>('*')]
      .filter((el) => el.style.backgroundColor === 'rgb(255, 0, 0)');
    expect(red).toHaveLength(1);
  });
});

describe('the page reports the zoom it shows', () => {
  it('after the zoom changes without a new render', () => {
    choose('zoom', '2');
    expect($('panel').style.transform).toBe('scale(2)');
    expect(text('meta')).toContain('@ 200%');
  });
});

describe('inspector and warning groups', () => {
  it('explains a value with the forced states and the theme of the render', () => {
    const doc = parse(
      `${UI}<ui:Button name="cta" class="p"/></ui:UXML>`,
      '.p { color: rgb(1, 1, 1); } .p:hover { color: rgb(2, 2, 2); }',
    );
    const options = { theme: 'editor' as const, states: { '#cta': ['hover'] } };
    const result = render(doc, document.createElement('div'), { size: { width: 100, height: 100 }, ...options });
    try {
      const id = [...result.boxes.keys()].find((k) => result.styles!.get(k)?.get('color')?.value === 'rgb(2, 2, 2)')!;
      const rows = inspectElement(doc, result, id, options)!.styles;
      const color = rows.find((r) => r.property === 'color')!;
      expect(color.candidates.find((c) => c.winner)!.value).toBe('rgb(2, 2, 2)');
      for (const row of rows) {
        const winner = row.candidates.find((c) => c.winner);
        if (winner !== undefined) expect(winner.value, row.property).toBe(row.value);
      }
    } finally {
      result.dispose();
    }
  });

  it('files a font fallback and a version difference under Preview / Version, not under Issues', () => {
    const grouped = groupWarnings([
      { kind: 'unsupported-property', reason: 'font-fallback', message: 'f' },
      { kind: 'unsupported-property', reason: 'version-dependent', message: 'v' },
    ]);
    expect(grouped.differences).toHaveLength(2);
    expect(grouped.issues).toEqual([]);
  });
});
