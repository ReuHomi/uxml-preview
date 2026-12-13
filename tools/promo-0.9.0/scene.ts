/**
 * Purpose:      the 0.9.0 promo scene. Every screen in it is drawn by this repository's renderer
 *               (src/), from Settings.uxml/.uss, the screen the 0.8.0 promo used. The 0.9.0 beat
 *               adds only properties measured on Unity 6000.7.0f1 (gap, linear-gradient, box-shadow).
 * Deps/Effects: renders two panels into #stage and exposes window.seek(t) and window.ready for
 *               record.mjs. seek is a pure function of t: frames can be captured in any order.
 */
import { loadLayoutEngine, parse, render } from '../../src/index';
import type { ElementNode, RenderResult } from '../../src/index';
import uxml from './Settings.uxml?raw';
import uss from './Settings.uss?raw';
import { TILES, ZINDEX, drawTile } from './showcase';

declare global { interface Window { seek(t: number): void; ready: Promise<{ warnings: string[]; duration: number }> } }

const ADDED = `/* Unity 6.7 */
.profile { box-shadow: 0px 6px 16px rgba(0, 0, 0, 0.16); }
.btn--primary { background-image: linear-gradient(90deg, #4F6D8F, #7A5FA8); }
.stepper { gap: 6px; }
.footer { gap: 8px; }
.btn { margin: 0; }`;

export const DURATION = 15.8;
const stage = document.getElementById('stage')!;
const el = (tag: string, cls: string, parent: HTMLElement, html = ''): HTMLElement => {
  const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; parent.appendChild(e); return e;
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function hiXml(line: string): string {
  return esc(line)
    .replace(/(&lt;\/?)([\w:]+)/g, '$1<span class="k">$2</span>')
    .replace(/([\w-]+)=(&quot;|")([^"]*)"/g, '<span class="a">$1</span>=<span class="s">"$3"</span>');
}
function hiUss(line: string): string {
  if (/^\s*\/\*/.test(line)) return `<span class="c">${esc(line)}</span>`;
  return esc(line)
    .replace(/^([^{]*)\{/, (_m, sel) => `<span class="k">${sel}</span>{`)
    .replace(/([\w-]+):\s/g, '<span class="a">$1</span>: ')
    .replace(/(#[0-9A-Fa-f]{6}|\d+px|rgba?\([^)]*\))/g, '<span class="p">$1</span>');
}

// --- frame
el('div', 'top', stage, '<span class="brand">uxml-preview</span><span class="ver">0.9.0</span><span class="tag">Unity UI Toolkit UXML &amp; USS, in the browser</span>');
const code = el('div', 'card code', stage);
const tabs = el('div', 'tabs', code, '<span class="tab on" id="t-uxml">Settings.uxml</span><span class="tab" id="t-uss">Settings.uss</span>');
const src = el('div', 'src', code);
const linesXml = el('div', 'lines', src, uxml.split('\n').map(hiXml).join('\n'));
const ussTail = uss.trimEnd().split('\n').slice(-12);
const linesUss = el('div', 'lines', src);
const browser = el('div', 'card browser', stage, '<div class="chrome"><span class="dots"><i></i><i></i><i></i></span><span class="url">reuhomi.github.io/uxml-preview</span></div>');
const viewport = el('div', 'viewport', browser);
const panel = el('div', 'panel', viewport);
const base = el('div', '', panel);
const next = el('div', '', panel);
const boxes = el('div', 'boxes', viewport);
const caption = el('div', 'caption', stage);
const dim = el('div', 'dim', stage);
const showTitle = el('div', 'show-title', stage, 'New in 0.9.0, drawn by the same renderer');
const grid = el('div', 'grid', stage);
const slots = [0, 1, 2, 3, -1, 4].map(() => el('div', 'slot', grid));
const zA = el('div', 'zlayer', slots[4]!);
const zB = el('div', 'zlayer', slots[4]!);
const end = el('div', 'end', stage, `<div class="big">uxml-preview</div><div class="pill">0.9.0</div>
  <div class="line">Unity UI Toolkit UXML &amp; USS, rendered in the browser.</div>
  <div class="feat">Unity 6.7 reference · SVG icons, gap, gradients, box-shadow, z-index · template slots</div>`);

// --- the two screens, drawn by the library
const fontFor = (path: string) => ({ family: /SemiBold/.test(path) ? 'PromoInterSemi' : 'PromoInterRegular' });
function draw(target: HTMLElement, sheet: string): RenderResult {
  return render(parse(uxml, sheet), target, { size: { width: 800, height: 600 }, resolveFont: fontFor });
}
let named: Array<{ x: number; y: number; w: number; h: number }> = [];

window.ready = (async () => {
  await Promise.all([document.fonts.load('13px PromoInterRegular'), document.fonts.load('13px PromoInterSemi'), document.fonts.load('13px PromoInter')]);
  await loadLayoutEngine();
  const a = draw(base, uss);
  const b = draw(next, uss + '\n' + ADDED + '\n');
  const origin = base.getBoundingClientRect();
  const ids: number[] = [];
  const walk = (n: ElementNode) => { if (n.attributes.some((x) => x.name === 'name')) ids.push(n.id as unknown as number); n.children.forEach(walk); };
  walk(a.document!.root);
  named = ids.map((id) => a.elements.get(id as never)).filter((e): e is HTMLElement => !!e).map((e) => {
    const r = e.getBoundingClientRect();
    return { x: (r.left - origin.left) / 0.78, y: (r.top - origin.top) / 0.78, w: r.width / 0.78, h: r.height / 0.78 };
  });
  for (const n of named) { const d = document.createElement('div'); Object.assign(d.style, { left: `${n.x}px`, top: `${n.y}px`, width: `${n.w}px`, height: `${n.h}px` }); boxes.appendChild(d); }
  const TILE = { width: 352, height: 196 };
  const drawn = [0, 1, 2, 3, -1, 4].map((k, i) => (k < 0 ? null : drawTile(slots[i]!, TILES[k]!, TILE)));
  const z = [drawTile(zA, ZINDEX[0], TILE), drawTile(zB, ZINDEX[1], TILE)];
  const tileWarnings = [...drawn, ...z].flatMap((r) => (r ? r.warnings : []));
  const warnings = [...a.warnings, ...b.warnings, ...tileWarnings].map((w) => `${w.kind}/${w.reason ?? ''}: ${w.message}`);
  window.seek(0);
  return { warnings, duration: DURATION };
})();

// --- timeline
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp(x); return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2; };
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));

window.seek = (t: number) => {
  const intro = span(t, 0, 0.6);
  stage.style.opacity = String(intro);
  // A: write UXML, see the screen
  const wipe = span(t, 0.5, 3.2);
  base.style.clipPath = `inset(0 0 ${100 - wipe * 100}% 0)`;
  linesXml.style.transform = `translateY(${-span(t, 0.6, 3.6) * 760}px)`;
  const onUss = t >= 3.8;
  linesXml.style.display = onUss ? 'none' : '';
  linesUss.style.display = onUss ? '' : 'none';
  document.getElementById('t-uxml')!.className = onUss ? 'tab' : 'tab on';
  document.getElementById('t-uss')!.className = onUss ? 'tab on' : 'tab';
  // B: type the 6.7 properties, then redraw
  if (onUss) {
    const chars = Math.floor(clamp((t - 4.2) / 2.6) * ADDED.length);
    const typed = ADDED.slice(0, chars).split('\n');
    const rows = [...ussTail.map(hiUss), '', ...typed.map((l, i) => `<span class="type-line">${hiUss(l)}${i === typed.length - 1 && t < 7.2 ? '<span class="cursor"></span>' : ''}</span>`)];
    linesUss.innerHTML = rows.join('\n');
    linesUss.style.transform = `translateY(${-span(t, 3.8, 4.4) * 40}px)`;
  }
  next.style.opacity = String(span(t, 7.0, 7.5));
  base.style.opacity = String(1 - span(t, 7.0, 7.5));
  // C: every named box
  const shown = Math.floor(span(t, 8.2, 9.6) * named.length);
  [...boxes.children].forEach((d, i) => { (d as HTMLElement).style.opacity = i < shown ? '1' : '0'; });
  boxes.style.opacity = String(1 - span(t, 10.1, 10.5));
  // captions
  const cap = t < 3.8 ? ['Write UXML and USS. See the screen in your browser.', '']
    : t < 8.0 ? ['<b>Unity 6.7</b> is the reference. gap, gradients and box-shadow are drawn as measured on 6000.7.0f1.', '']
    : ['<b>1121 / 1148</b> coordinates within 0.5 px of a Unity 6.7 runtime panel', 'Yoga lays it out, the same engine UI Toolkit uses. Every difference is named in the docs.'];
  caption.innerHTML = `${cap[0]}${cap[1] ? `<small>${cap[1]}</small>` : ''}`;
  const capIn = t < 3.8 ? span(t, 0.6, 1.0) : t < 8.0 ? span(t, 4.0, 4.4) * (1 - span(t, 7.7, 8.0)) : span(t, 8.2, 8.6) * (1 - span(t, 10.3, 10.6));
  caption.style.opacity = String(t < 3.8 ? capIn * (1 - span(t, 3.5, 3.8)) : capIn);
  // D: the 0.9.0 additions, one tile each
  const d = span(t, 10.5, 11.0) * (1 - span(t, 14.1, 14.4));
  dim.style.opacity = String(d);
  showTitle.style.opacity = String(d);
  showTitle.style.transform = `translateY(${(1 - span(t, 10.6, 11.1)) * 12}px)`;
  slots.forEach((el2, i) => {
    const k = span(t, 10.9 + i * 0.22, 11.4 + i * 0.22);
    el2.style.opacity = String(k * (1 - span(t, 14.1, 14.4)));
    el2.style.transform = `translateY(${(1 - k) * 18}px)`;
  });
  zB.style.opacity = String(span(t, 12.9, 13.3));
  zA.style.opacity = String(1 - span(t, 12.9, 13.3));
  // E: end card
  end.style.opacity = String(span(t, 14.3, 14.7));
};
