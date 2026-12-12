// Unity 6000.7, Image and Image vs VisualElement.style.backgroundImage.
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { liveNodeCount, loadLayoutEngine, parse, render, serialize } from '../../src/index';
import type { RenderOptions, RenderResult } from '../../src/index';
import { prepareSvg } from '../../src/svg';

beforeAll(loadLayoutEngine);
const results: RenderResult[] = [];
afterEach(() => {
  for (const r of results.splice(0)) r.dispose();
  expect(liveNodeCount()).toBe(0);
});

const svg = (fill = 'white') => prepareSvg('<svg width="32" height="16"><rect width="32" height="16" fill="' + fill + '"/></svg>');
const row = 'flex-direction: row; align-items: flex-start;';
const image = '[data-uxml-image]';
const tint = '[data-uxml-tint]';
function draw(body: string, uss = '', resolver: RenderOptions['resolveAsset'] = () => svg(),
  states: RenderOptions['states'] = {}) {
  const xml = '<ui:UXML xmlns:ui="UnityEngine.UIElements" xmlns:other="Game.UI"><ui:VisualElement style="' +
    row + '">' + body + '</ui:VisualElement></ui:UXML>';
  const doc = parse(xml, uss);
  const host = document.createElement('div');
  const r = render(doc, host, {
    size: { width: 320, height: 200 }, resolveAsset: resolver, states,
    measureText: () => ({ width: 0, height: 0 }),
  });
  results.push(r);
  expect(serialize(doc).uxml).toBe(xml);
  const id = doc.root.children[0]!.children[0]!.id;
  return { ...r, box: r.boxes.get(id)!, el: r.elements.get(id)!, host };
}

it('reproduces the 6000.7.0f1 runtime panel, including the positions after each Image', () => {
  const xml = readFileSync('tests/render/image-6000.7.0f1.uxml', 'utf8');
  const doc = parse(xml, '');
  const host = document.createElement('div');
  const r = render(doc, host, {
    size: { width: 800, height: 600 },
    measureText: () => ({ width: 0, height: 0 }),
    resolveAsset: path => {
      if (path === 'raster.svg') return { url: 'raster.png', width: 32, height: 16 };
      if (path === 'alt.svg') return prepareSvg('<svg width="48" height="24"><rect width="48" height="24" fill="white"/></svg>');
      return path === 'icon.svg' ? svg() : null;
    },
  });
  results.push(r);
  // PanelDump, 800 x 600, constant pixel size, scale 1. Values are x, y, width, height.
  const expected = {
    attr: [0, 0, 32, 16], uss: [0, 16, 48, 24], conflict: [0, 40, 64, 64],
    width: [0, 104, 64, 16], height: [0, 120, 32, 64], overlay: [0, 184, 5, 7],
    bg: [0, 191, 0, 0], raster: [0, 191, 32, 16], rasterWidth: [0, 207, 64, 16],
    default: [0, 223, 64, 64], crop: [0, 287, 64, 64], none: [0, 351, 0, 0],
  };
  const nodes = doc.root.children[0]!.children;
  expect(nodes).toHaveLength(Object.keys(expected).length);
  for (const [name, rect] of Object.entries(expected)) {
    const node = nodes.find(n => n.attributes.some(a => a.name === 'name' && a.value === name))!;
    const box = r.boxes.get(node.id)!;
    expect([box.left, box.top, box.width, box.height], name).toEqual(rect);
    const layer = r.elements.get(node.id)!.querySelector<HTMLElement>(image);
    if (name === 'bg' || name === 'none') expect(layer).toBeNull();
    else if (name === 'conflict' || name === 'uss') {
      expect(layer!.style.maskSize).toBe(name === 'conflict' ? '100% 100%' : 'cover');
      expect(layer!.style.backgroundColor).toBe(name === 'conflict' ? 'rgb(255, 0, 0)' : 'rgb(0, 0, 255)');
    } else expect(layer!.style.backgroundSize).toBe(name === 'crop' ? 'cover' : 'contain');
  }
  expect(r.warnings).toEqual([]);
});

describe('Image source selection', () => {
  it('uses the attribute for the foreground and keeps the background under it', () => {
    const resolver = vi.fn((path: string, _form: string) => path === 'back.png' ? 'back.png' : svg());
    const r = draw('<ui:Image source="project://database/Assets/a.svg?fileID=1&amp;guid=2#a" ' +
      'style="--unity-image: resource(other); background-image: url(back.png);"/>', '', resolver);
    expect(resolver.mock.calls).toEqual([['project://database/Assets/a.svg?fileID=1&guid=2#a', 'url'], ['back.png', 'url']]);
    expect(r.el.style.backgroundImage).toContain('back.png');
    expect(r.el.querySelector(image)).not.toBeNull();
    expect(r.box).toMatchObject({ width: 32, height: 16 });
  });
  it('passes the winning custom property through the existing asset hook once', () => {
    const resolver = vi.fn(() => svg());
    const r = draw('<ui:Image name="x"/>', '#x { --icon: resource(Icons/add); --unity-image: var(--icon); }', resolver);
    expect(resolver.mock.calls).toEqual([['Icons/add', 'resource']]);
    expect(r.box.width).toBe(32);
  });
  it('selects a source at the nearest namespace declaration', () => {
    const resolver = vi.fn(() => svg());
    draw('<ui:VisualElement xmlns:other="UnityEngine.UIElements"><other:Image source="yes"/></ui:VisualElement>' +
      '<other:Image source="no"/><ui:Image xmlns:ui="Game.UI" source="no"/>', '', resolver);
    expect(resolver.mock.calls).toEqual([['yes', 'url']]);
  });
  it('can resolve a failed first pass on the next render', () => {
    const resolver = vi.fn().mockReturnValueOnce(null).mockReturnValueOnce(svg());
    const body = '<ui:Image source="refresh.svg"/>';
    expect(draw(body, '', resolver).warnings.some(w => w.kind === 'asset-unresolved')).toBe(true);
    const next = draw(body, '', resolver);
    expect(next.warnings).toEqual([]);
    expect(next.box.width).toBe(32);
    expect(resolver).toHaveBeenCalledTimes(2);
  });
  it('distinguishes inline entity quotes from the asset name', () => {
    const resolver = vi.fn(() => svg());
    draw('<ui:Image style="--unity-image: url(&quot;한 글.svg&quot;);"/>', '', resolver);
    expect(resolver.mock.calls).toEqual([['한 글.svg', 'url']]);
  });
  it('does not request sources for a custom type, a normal box, or a cleared Image', () => {
    const resolver = vi.fn(() => svg());
    draw('<other:Image source="a"/><ui:VisualElement style="--unity-image: url(b);"/>' +
      '<ui:Image style="--unity-image: none;"/>', '', resolver);
    expect(resolver).not.toHaveBeenCalled();
  });
  it('reports an invalid custom property without a file request', () => {
    const resolver = vi.fn(() => svg());
    const r = draw('<ui:Image style="--unity-image: bad;"/>', '', resolver);
    expect(resolver).not.toHaveBeenCalled();
    expect(r.warnings).toContainEqual(expect.objectContaining({ reason: 'invalid-value' }));
  });
});

describe('Image sizing and paint', () => {
  it('uses the natural size before Yoga positions the next item', () => {
    const r = draw('<ui:Image source="a.svg"/><ui:VisualElement style="width: 4px;"/>');
    const next = r.document!.root.children[0]!.children[1]!;
    expect(r.boxes.get(next.id)?.left).toBe(32);
    expect(r.warnings).toEqual([]);
  });
  it('keeps the size of a background out of layout', () => {
    expect(draw('<ui:Image style="background-image: url(a.svg);"/>').box).toMatchObject({ width: 0, height: 0 });
  });
  it('preserves one explicit dimension and the declared aspect ratio', () => {
    const r = draw('<ui:Image source="a.svg" style="width: 60px; aspect-ratio: 3;"/>');
    expect(r.box).toMatchObject({ width: 60, height: 20 });
  });
  it('uses a viewBox ratio with one known axis, not as a pixel size', () => {
    const onlyRatio = () => prepareSvg('<svg viewBox="0 0 32 16"><rect width="32" height="16"/></svg>');
    const known = draw('<ui:Image source="icon" style="width: 80px;"/>', '', onlyRatio);
    expect(known.box).toMatchObject({ width: 80, height: 40 });
    expect(known.warnings).toEqual([]);
    const unknown = draw('<ui:Image source="icon"/>', '', onlyRatio);
    expect(unknown.warnings.some(w => w.subject?.kind === 'property' && w.subject.affectsLayout)).toBe(true);
  });
  it('retains the original viewBox behavior for fit, and disables it for stretch only', () => {
    const resolve = () => prepareSvg('<svg width="32" height="16" viewBox="0 0 32 16" preserveAspectRatio="xMidYMid meet"><rect width="32" height="16"/></svg>');
    const r = draw('<ui:Image source="x" scale-mode="StretchToFill" style="background-image: url(x); background-size: contain;"/>', '', resolve);
    const front = decodeURIComponent(r.el.querySelector<HTMLElement>(image)!.style.backgroundImage);
    expect(front).toContain('preserveAspectRatio="none"');
    expect(front.match(/preserveAspectRatio=/g)).toHaveLength(1);
    expect(decodeURIComponent(r.el.style.backgroundImage)).toContain('xMidYMid meet');
  });
  it('does not let invalid host metadata break Yoga', () => {
    const r = draw('<ui:Image source="x"/>', '', () => ({ url: 'x.png', width: Infinity, height: -1 }));
    expect(r.box).toMatchObject({ width: 0, height: 0 });
    expect(r.warnings).toContainEqual(expect.objectContaining({ reason: 'not-rendered' }));
  });
  it('does not leak a partial tree on a host exception', () => {
    expect(() => draw('<ui:Image source="x"/>', '', () => { throw new Error('read failure'); })).toThrow('read failure');
    expect(liveNodeCount()).toBe(0);
  });
  it('never installs a leaf measurement on an Image that contains an overlay', () => {
    const r = draw('<ui:Image source="a.svg" style="width: 64px; height: 32px;"><ui:VisualElement/></ui:Image>');
    expect(r.el.querySelector(image)?.nextElementSibling?.hasAttribute('data-uxml-node')).toBe(true);
    expect(r.box).toMatchObject({ width: 64, height: 32 });
  });
  it.each([['ScaleToFit', 'contain'], ['ScaleAndCrop', 'cover'], ['StretchToFill', '100% 100%']])(
    'maps %s to the foreground only', (mode, size) => {
      const r = draw('<ui:Image source="a.svg" scale-mode="' + mode + '"/>');
      expect(r.el.querySelector<HTMLElement>(image)?.style.backgroundSize).toBe(size);
    });
  it('uses custom scale and tint values on a white icon', () => {
    const r = draw('<ui:Image style="--unity-image: url(a.svg); --unity-image-size: scale-and-crop; --unity-image-tint-color: red;"/>');
    const fg = r.el.querySelector<HTMLElement>(image)!;
    expect(fg.style.maskImage).toContain('data:image/svg+xml');
    expect(fg.style.maskSize).toBe('cover');
    expect(fg.style.backgroundColor).toBe('red');
    expect(r.warnings).toEqual([]);
  });
  it('does not replace multicolor pixels with a flat tint', () => {
    const r = draw('<ui:Image source="x" tint-color="blue"/>', '', () => svg('red'));
    expect(r.el.querySelector<HTMLElement>(image)?.style.backgroundImage).toContain('data:image/svg+xml');
    expect(r.warnings).toContainEqual(expect.objectContaining({ reason: 'not-rendered' }));
  });
  it('applies a background tint to the icon layer only', () => {
    const r = draw('<ui:VisualElement name="x"><ui:VisualElement/></ui:VisualElement>',
      '#x { background-image: resource(Icons/add); -unity-background-image-tint-color: red; }');
    expect(r.el.querySelector<HTMLElement>(tint)?.style.maskImage).toContain('data:image/svg+xml');
    expect(r.el.style.maskImage).toBeFalsy();
    expect(r.warnings).toEqual([]);
  });
  it.each([['hover', 'red'], ['active', 'green'], ['disabled', 'blue']] as const)(
    'uses the current %s tint and leaves the base source intact', (state, color) => {
      const r = draw('<ui:VisualElement name="x"/>',
        '#x { background-image: resource(icon); } #x:' + state + ' { -unity-background-image-tint-color: ' + color + '; }',
        () => svg(), { '#x': [state] });
      expect(r.el.querySelector<HTMLElement>(tint)?.style.backgroundColor).toBe(color);
      expect(r.warnings).toEqual([]);
    });
  it('does not put a mask over a text label', () => {
    const r = draw('<ui:Label text="Label" style="background-image:url(a);-unity-background-image-tint-color:red;"/>');
    expect(r.el.querySelector(tint)).toBeNull();
    expect(r.el.style.backgroundImage).toContain('data:image/svg+xml');
    expect(r.warnings.some(w => w.reason === 'not-rendered')).toBe(true);
  });
  it('keeps a shared tint warning when only one of two backgrounds can use the tint', () => {
    const r = draw('<ui:VisualElement class="x" style="background-image:url(a);"/>' +
      '<ui:VisualElement class="x" style="background-image:url(b);"/>',
      '.x { -unity-background-image-tint-color: blue; }', p => svg(p === 'a' ? 'white' : 'red'));
    expect(r.host.querySelectorAll(tint)).toHaveLength(1);
    expect(r.warnings.filter(w => w.reason === 'not-rendered')).toHaveLength(1);
  });
});

describe('Image diagnostics', () => {
  it('warns about missing dimensions only when they can change layout', () => {
    const auto = draw('<ui:Image source="x"/>', '', () => 'old.png');
    expect(auto.warnings.some(w => w.subject?.kind === 'property' && w.subject.affectsLayout)).toBe(true);
    const fixed = draw('<ui:Image source="x" style="width: 20px; height: 10px;"/>', '', () => 'old.png');
    expect(fixed.warnings).toEqual([]);
  });
  it('reports the original unresolved path and attribute location', () => {
    const r = draw('<ui:Image source="a.svg"/>', '', () => null);
    expect(r.warnings).toContainEqual(expect.objectContaining({
      kind: 'asset-unresolved', subject: { kind: 'asset', path: 'a.svg', form: 'url' },
      at: expect.objectContaining({ in: 'uxml' }),
    }));
    expect(r.el.querySelector<HTMLElement>(image)?.style.backgroundImage).toContain('gradient');
  });
  it('reports unsupported tint syntax and still paints the foreground', () => {
    const r = draw('<ui:Image source="a.svg" tint-color="not-a-color"/>');
    expect(r.warnings.some(w => w.subject?.kind === 'property' && w.subject.property === 'tint-color')).toBe(true);
    expect(r.el.querySelector<HTMLElement>(image)?.style.backgroundImage).toContain('data:image/svg+xml');
  });
  it('never hides the child mask limitation behind a successful background lookup', () => {
    const r = draw('<ui:VisualElement style="background-image:url(a.svg); overflow:hidden;"><ui:VisualElement/></ui:VisualElement>');
    expect(r.warnings.some(w => w.reason === 'not-rendered' && w.message.includes('clip'))).toBe(true);
  });
  it.each(['<ui:Image source="x.svg"/>', '<ui:VisualElement style="background-image:url(x.svg);"/>'])(
    'never retries a refused SVG as an ordinary URL', body => {
      const r = draw(body, '', () => prepareSvg('<svg><filter/></svg>'));
      expect(r.warnings.some(w => w.reason === 'not-rendered' && w.message.includes('filter'))).toBe(true);
      expect(r.host.innerHTML).not.toContain('x.svg');
      expect(r.host.innerHTML).not.toContain('[object Object]');
    });
});
