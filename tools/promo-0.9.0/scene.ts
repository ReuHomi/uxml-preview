/**
 * Purpose:      the 0.9.0 promo scene. Every screen in it is drawn by this repository's renderer
 *               (src/), from Settings.uxml/.uss (the 0.8.0 promo screen, with an empty icon slot in
 *               each nav button). The USS typed in the scene is applied one statement at a time:
 *               each state is a separate render, so the screen changes when a statement is finished.
 * Deps/Effects: renders every state into #stage and exposes window.seek(t) and window.ready for
 *               record.mjs. seek is a pure function of t: frames can be captured in any order.
 */
import { loadLayoutEngine, parse, render } from '../../src/index';
import type { ElementNode, RenderResult } from '../../src/index';
import uxml from './Settings.uxml?raw';
import uss from './Settings.uss?raw';
import { resolveAsset, checkIcons } from './icons';

declare global { interface Window { seek(t: number): void; ready: Promise<{ warnings: string[]; duration: number }> } }

/** Statements typed into Settings.uss. The screen is redrawn after each one. */
const STEPS: string[] = [
  '/* SVG icons, checked by prepareSvg */',
  '.nav-icon { -unity-background-image-tint-color: #8A8F98; }',
  '.i-general { background-image: url("icons/sliders.svg"); }',
  '.i-display { background-image: url("icons/monitor.svg"); }',
  '.i-audio { background-image: url("icons/speaker.svg"); }',
  '.i-controls { background-image: url("icons/gamepad.svg"); }',
  '.i-account { background-image: url("icons/user.svg"); }',
  '',
  '/* Unity 6.7 */',
  '.profile { box-shadow: 0px 6px 16px rgba(0, 0, 0, 0.16); }',
  '.btn--primary {\n    background-image: linear-gradient(90deg, #4F6D8F, #7A5FA8); }',
  '.stepper { gap: 6px; }',
  '.footer { gap: 8px; }\n.btn { margin: 0; }',
];
const CPS = 70;          // typed characters per second
const PAUSE = 0.32;      // hold after each statement, while the screen redraws
const T_USS = 3.6;       // the USS tab opens
const T_TYPE = 4.0;      // typing starts
const starts: number[] = [];
const ends: number[] = [];
{
  let t = T_TYPE;
  for (const s of STEPS) { starts.push(t); t += s.length / CPS; ends.push(t); t += s.length ? PAUSE : 0.15; }
}
const T_TYPED = ends[ends.length - 1]! + 0.5;
const T_BOX = T_TYPED + 0.4;
const T_END = T_BOX + 2.9;
export const DURATION = T_END + 1.6;
const SVG_STEPS = 7;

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
el('div', 'tabs', code, '<span class="tab on" id="t-uxml">Settings.uxml</span><span class="tab" id="t-uss">Settings.uss</span>');
const src = el('div', 'src', code);
const linesXml = el('div', 'lines', src, uxml.split('\n').map(hiXml).join('\n'));
const ussTail = uss.trimEnd().split('\n').slice(-5);
const linesUss = el('div', 'lines', src);
const browser = el('div', 'card browser', stage, '<div class="chrome"><span class="dots"><i></i><i></i><i></i></span><span class="url">reuhomi.github.io/uxml-preview</span></div>');
const viewport = el('div', 'viewport', browser);
const panel = el('div', 'panel', viewport);
const layers = [uss, ...STEPS.map(() => '')].map(() => el('div', '', panel));
const boxes = el('div', 'boxes', viewport);
const caption = el('div', 'caption', stage);
const end = el('div', 'end', stage, `<div class="big">uxml-preview</div><div class="pill">0.9.0</div>
  <div class="line">Unity UI Toolkit UXML &amp; USS, rendered in the browser.</div>
  <div class="feat">Static SVG icons · Unity 6.7 reference · gap, gradients, box-shadow, z-index · template slots</div>`);

// --- every state, drawn by the library
const fontFor = (path: string) => ({ family: /SemiBold/.test(path) ? 'PromoInterSemi' : 'PromoInterRegular' });
function draw(target: HTMLElement, sheet: string): RenderResult {
  return render(parse(uxml, sheet), target, { size: { width: 800, height: 600 }, resolveFont: fontFor, resolveAsset });
}
let named: Array<{ x: number; y: number; w: number; h: number }> = [];

window.ready = (async () => {
  await Promise.all([document.fonts.load('13px PromoInterRegular'), document.fonts.load('13px PromoInterSemi'), document.fonts.load('13px PromoInter')]);
  await loadLayoutEngine();
  const results = layers.map((layer, k) => draw(layer, uss + '\n' + STEPS.slice(0, k).join('\n') + '\n'));
  const a = results[0]!;
  const origin = layers[0]!.getBoundingClientRect();
  const ids: number[] = [];
  const walk = (n: ElementNode) => { if (n.attributes.some((x) => x.name === 'name')) ids.push(n.id as unknown as number); n.children.forEach(walk); };
  walk(a.document!.root);
  named = ids.map((id) => a.elements.get(id as never)).filter((e): e is HTMLElement => !!e).map((e) => {
    const r = e.getBoundingClientRect();
    return { x: (r.left - origin.left) / 0.78, y: (r.top - origin.top) / 0.78, w: r.width / 0.78, h: r.height / 0.78 };
  });
  for (const n of named) { const d = document.createElement('div'); Object.assign(d.style, { left: `${n.x}px`, top: `${n.y}px`, width: `${n.w}px`, height: `${n.h}px` }); boxes.appendChild(d); }
  const seen = new Set<string>();
  const warnings = [...checkIcons(), ...results.flatMap((r) => r.warnings.map((w) => `${w.kind}/${w.reason ?? ''}: ${w.message}`))]
    .filter((w) => (seen.has(w) ? false : (seen.add(w), true)));
  window.seek(0);
  return { warnings, duration: DURATION };
})();

// --- timeline
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp(x); return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2; };
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));

window.seek = (t: number) => {
  stage.style.opacity = String(span(t, 0, 0.6));
  // A: write UXML, see the screen
  const wipe = span(t, 0.5, 3.0);
  layers[0]!.style.clipPath = `inset(0 0 ${100 - wipe * 100}% 0)`;
  linesXml.style.transform = `translateY(${-span(t, 0.6, 3.4) * 760}px)`;
  const onUss = t >= T_USS;
  linesXml.style.display = onUss ? 'none' : '';
  linesUss.style.display = onUss ? '' : 'none';
  document.getElementById('t-uxml')!.className = onUss ? 'tab' : 'tab on';
  document.getElementById('t-uss')!.className = onUss ? 'tab on' : 'tab';
  // B: type one statement at a time; the screen follows each finished statement
  if (onUss) {
    const typed: string[] = [];
    STEPS.forEach((s, i) => {
      if (t < starts[i]!) return;
      const n = Math.floor(clamp((t - starts[i]!) / Math.max(ends[i]! - starts[i]!, 1e-3)) * s.length);
      typed.push(...s.slice(0, n).split('\n'));
    });
    const typing = t < T_TYPED;
    const rows = [...ussTail.map(hiUss), '', ...typed.map((l, i) => `<span class="type-line">${hiUss(l)}${typing && i === typed.length - 1 ? '<span class="cursor"></span>' : ''}</span>`)];
    linesUss.innerHTML = rows.join('\n');
    linesUss.style.transform = `translateY(${-span(t, T_USS, T_TYPE) * 20}px)`;
  }
  let shown = 0;
  layers.forEach((layer, k) => {
    if (k === 0) return;
    const on = span(t, ends[k - 1]!, ends[k - 1]! + 0.22);
    layer.style.opacity = String(on);
    if (on > 0) shown = k;
  });
  layers.forEach((layer, k) => { if (k < shown - 1) layer.style.opacity = '0'; });
  // the camera moves in on the sidebar while the icons are typed, then back out
  const svgEnd = ends[SVG_STEPS - 1]! + PAUSE;
  const zoom = span(t, T_TYPE - 0.4, T_TYPE + 0.3) * (1 - span(t, svgEnd + 0.1, svgEnd + 0.7));
  panel.style.transform = `scale(${0.78 + zoom * (1.75 - 0.78)})`;
  // C: every named box
  const count = Math.floor(span(t, T_BOX, T_BOX + 1.4) * named.length);
  [...boxes.children].forEach((d, i) => { (d as HTMLElement).style.opacity = i < count ? '1' : '0'; });
  boxes.style.opacity = String(1 - span(t, T_END - 0.5, T_END - 0.1));
  // captions
  const svgDone = ends[SVG_STEPS - 1]! + PAUSE;
  const cap = t < T_USS ? ['Write UXML and USS. See the screen in your browser.', '']
    : t < svgDone ? ['<b>SVG icons</b>: a static subset, checked by prepareSvg and tinted like a white Unity icon.', '']
    : t < T_BOX ? ['<b>Unity 6.7</b> is the reference. box-shadow, gradients and gap are drawn as measured on 6000.7.0f1.', '']
    : ['<b>1121 / 1148</b> coordinates within 0.5 px of a Unity 6.7 runtime panel', 'Yoga lays it out, the same engine UI Toolkit uses. Every difference is listed in the docs.'];
  caption.innerHTML = `${cap[0]}${cap[1] ? `<small>${cap[1]}</small>` : ''}`;
  const capIn = t < T_USS ? span(t, 0.6, 1.0) * (1 - span(t, T_USS - 0.3, T_USS))
    : t < svgDone ? span(t, T_TYPE - 0.2, T_TYPE + 0.2) * (1 - span(t, svgDone - 0.25, svgDone))
    : t < T_BOX ? span(t, svgDone, svgDone + 0.3) * (1 - span(t, T_BOX - 0.3, T_BOX))
    : span(t, T_BOX, T_BOX + 0.4) * (1 - span(t, T_END - 0.3, T_END));
  caption.style.opacity = String(capIn);
  // D: end card
  end.style.opacity = String(span(t, T_END, T_END + 0.4));
};
