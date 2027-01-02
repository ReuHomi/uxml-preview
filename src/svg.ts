/**
 * Static SVG for image URLs only. See Unity 6000.7, "Work with vector graphics".
 * A host must read the bytes before it supplies a URL. Never insert the source
 * into a page. A successful result describes the supported subset, not pixel
 * parity with Unity's tessellator or a general SVG conformance check.
 */
import { SaxesParser } from 'saxes';

export type SvgResult =
  | { ok: true; url: string; stretchUrl?: string; width?: number; height?: number; aspectRatio?: number; whiteOnly: boolean }
  | { ok: false; reason: 'invalid' | 'unsafe' | 'unsupported' | 'limit'; detail: string };

type Failure = Extract<SvgResult, { ok: false }>;
type Attrs = Record<string, string>;
const SVG = 'http://www.w3.org/2000/svg';
const shapes = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line']);
const gradients = new Set(['linearGradient', 'radialGradient']);
const containers = new Set(['svg', 'defs', 'g', 'clipPath']);
const paint = new Set(['fill', 'stroke', 'stop-color']);
const geometry = new Set(['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
  'fx', 'fy', 'width', 'height', 'offset', 'opacity', 'fill-opacity', 'stroke-opacity',
  'stop-opacity', 'stroke-width', 'stroke-miterlimit', 'stroke-dashoffset']);
const keywords: Record<string, string[]> = {
  'stroke-linecap': ['butt', 'round', 'square'],
  'stroke-linejoin': ['miter', 'round', 'bevel'],
  'fill-rule': ['nonzero', 'evenodd'],
  'clip-rule': ['nonzero', 'evenodd'],
  gradientUnits: ['userSpaceOnUse', 'objectBoundingBox'],
  spreadMethod: ['pad', 'reflect', 'repeat'],
};

class Refusal {
  constructor(readonly reason: Failure['reason'], readonly detail: string) {}
}
function reject(reason: Failure['reason'], detail: string): never {
  throw new Refusal(reason, detail);
}

const number = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
function scalar(s: string, at: number): string {
  number.lastIndex = at;
  const token = number.exec(s)?.[0];
  if (!token || !Number.isFinite(Number(token))) reject('invalid', 'number');
  return token;
}

function numbers(s: string): number[] {
  return s.trim().split(/(?:\s*,\s*|\s+)/).map(part => {
    if (scalar(part, 0) !== part) reject('invalid', 'number list');
    return Number(part);
  });
}

// SVG paths permit implicit repetitions, adjacent signs and adjacent arc flags.
// Reject incomplete segments instead of accepting a browser's partial drawing.
function checkPath(s: string): void {
  const arity: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  if (!/^[mM]/.test(s)) reject('invalid', 'path start');
  let command = '';
  let i = 0;
  function space() { while (i < s.length && /\s/.test(s[i]!)) i++; }
  while (i < s.length) {
    const next = s[i]!.toUpperCase();
    if (Object.hasOwn(arity, next)) {
      command = next;
      i++;
      space();
    } else if (command === 'Z') reject('invalid', 'path after close');
    const count = arity[command]!;
    for (let j = 0; j < count; j++) {
      if (command === 'A' && (j === 3 || j === 4)) {
        if (s[i] !== '0' && s[i] !== '1') reject('invalid', 'arc flag');
        i++;
      } else i += scalar(s, i).length;
      space();
      if (s[i] === ',') {
        i++;
        space();
        if (i === s.length || /[a-z]/i.test(s[i]!)) reject('invalid', 'path comma');
      }
    }
  }
}

function dimensions(a: Attrs) {
  // Percentages need a viewport. A viewBox supplies a ratio, not pixels.
  function pixels(value?: string) {
    if (value === undefined) return;
    const n = Number.parseFloat(value);
    if (!(n > 0)) reject('invalid', 'viewport');
    if (value.endsWith('%')) return;
    if (n > 16384) reject('limit', 'viewport');
    return n;
  }
  const width = pixels(a.width);
  const height = pixels(a.height);
  let aspectRatio: number | undefined;
  if (a.viewBox !== undefined) {
    const box = numbers(a.viewBox);
    if (box.length !== 4 || box[2]! <= 0 || box[3]! <= 0) reject('invalid', 'viewBox');
    aspectRatio = box[2]! / box[3]!;
  }
  if (width && height) aspectRatio = width / height;
  if (aspectRatio !== undefined && (!Number.isFinite(aspectRatio) || aspectRatio <= 0)) {
    reject('invalid', 'aspect ratio');
  }
  return { ...(width && { width }), ...(height && { height }), ...(aspectRatio && { aspectRatio }) };
}

const transformArgs: Record<string, number[]> = {
  matrix: [6], translate: [1, 2], scale: [1, 2], rotate: [1, 3], skewX: [1], skewY: [1],
};

function checkValue(name: string, value: string): void {
  if (name === 'id' && /^[\w.-]+$/.test(value)) return;
  if (name === 'viewBox') { numbers(value); return; }
  if (name === 'preserveAspectRatio' && /^(none|x(Min|Mid|Max)Y(Min|Mid|Max)( (meet|slice))?)$/.test(value)) return;
  if (name === 'd') return checkPath(value);
  if (name === 'points' && numbers(value).length % 2 === 0) return;
  if (name === 'stroke-dasharray' && (value === 'none' || numbers(value).every(n => n >= 0))) return;
  if (name === 'transform' || name === 'gradientTransform') {
    const transforms = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)\s*/y;
    if (!value || value.endsWith(',')) reject('invalid', name);
    let i = 0;
    while (i < value.length) {
      transforms.lastIndex = i;
      const t = transforms.exec(value);
      if (!t) reject('invalid', name);
      if (!transformArgs[t[1]!]!.includes(numbers(t[2]!).length)) reject('invalid', name);
      i = transforms.lastIndex;
      if (value[i] === ',') {
        i++;
        while (i < value.length && /\s/.test(value[i]!)) i++;
      }
    }
    return;
  }
  if (geometry.has(name)) {
    const suffix = value.slice(scalar(value, 0).length);
    if (/^(width|height|r|rx|ry|stroke-width)$/.test(name) && Number.parseFloat(value) < 0) reject('invalid', name);
    if (suffix === '' || suffix === '%' || suffix === 'px') return;
    reject('unsupported', name + ' unit');
  }
  if (Object.hasOwn(keywords, name) && keywords[name]!.includes(value)) return;
  if (paint.has(name)) {
    if (/^(?:[a-z]+|#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8}))$/i.test(value)) return;
    const rgb = /^(rgba?)\(([^()]*)\)$/i.exec(value);
    if (rgb) {
      const parts = rgb[2]!.split(',').map(p => p.trim().replace(/%$/, ''));
      if (parts.length !== rgb[1]!.length || parts.some(p => scalar(p, 0) !== p)) reject('invalid', name);
      return;
    }
  }
  if (name === 'clip-path' && value === 'none') return;
  if (/^on/i.test(name) || name === 'href' || /url\s*\(/i.test(value)) reject('unsafe', name);
  reject('unsupported', name);
}

interface Frame {
  tag: string;
  fill: string;
  stroke: string;
  inClip: boolean;
  inDefs: boolean;
}
const renderingHint = /^(?:shape|text|image|color)-rendering$/;
const white = /^(?:none|white|#fff|#ffffff)$/i;

/** Rebuild only recognized SVG names and values. No original markup is copied. */
export function prepareSvg(source: string): SvgResult {
  const maxBytes = 1024 * 1024;
  if (source.length > maxBytes || new TextEncoder().encode(source).length > maxBytes) {
    return { ok: false, reason: 'limit', detail: 'bytes' };
  }
  const out: string[] = [];
  const stack: Frame[] = [];
  const ids = new Map<string, string>();
  const refs: { id: string; clip: boolean }[] = [];
  let namespace = '';
  let size: ReturnType<typeof dimensions> = {};
  let stretchRoot: string | undefined;
  let whiteOnly = true;
  let nodes = 0;
  let attributes = 0;
  const parser = new SaxesParser({ xmlns: true });
  parser.on('error', () => reject('invalid', 'XML'));
  parser.on('doctype', () => reject('unsafe', 'DOCTYPE'));
  parser.on('processinginstruction', () => reject('unsafe', 'processing instruction'));
  parser.on('attribute', () => {
    if (++attributes > 16384) reject('limit', 'attributes');
  });
  const description = (tag?: string) => tag === 'title' || tag === 'desc';
  const text = (s: string) => {
    if (s.trim() && !description(stack.at(-1)?.tag)) reject('invalid', 'text content');
  };
  parser.on('text', text);
  parser.on('cdata', text);
  parser.on('opentag', element => {
    if (++nodes > 4096 || stack.length >= 64) reject('limit', 'elements or depth');
    const parent = stack.at(-1);
    const tag = element.local;
    if (!parent) namespace = element.uri;
    if ((namespace !== SVG && namespace !== '') || element.uri !== namespace) reject('unsupported', 'namespace');
    if (!parent && tag !== 'svg') reject('invalid', 'root');
    if (parent && tag === 'svg') reject('unsupported', 'nested viewport');
    if (tag === 'script' || tag === 'foreignObject') reject('unsafe', tag);
    if (!shapes.has(tag) && !containers.has(tag) && !gradients.has(tag) && tag !== 'stop' && !description(tag)) {
      reject('unsupported', tag);
    }
    if (parent && !description(tag) && (gradients.has(parent.tag) ? tag !== 'stop'
        : !containers.has(parent.tag) || tag === 'stop')) reject('invalid', 'parent');
    const inClip = tag === 'clipPath' || !!parent?.inClip;
    if (parent?.inClip && !shapes.has(tag) && !description(tag)) reject('unsupported', 'clip content');
    const a: Attrs = Object.create(null);
    for (const attr of Object.values(element.attributes)) {
      if (attr.uri === 'http://www.w3.org/2000/xmlns/') continue;
      // Editors write these by default. None of them changes painted geometry
      // (SVG 1.1 §5.1.2, §10.15; SVG 2 §4.4), so drop them instead of refusing.
      // The rendering hints go too, with any value: Unity imports the same mesh with and without them
      // (6000.7.0f1, v0100/svg-import.json), and a browser would draw crispEdges differently.
      if (attr.uri === 'http://www.w3.org/XML/1998/namespace' && attr.local === 'space') continue;
      if (!attr.uri && !attr.prefix && (/^data-[\w.-]+$/.test(attr.local)
          || renderingHint.test(attr.local)
          || (!parent && (attr.local === 'version' || attr.local === 'baseProfile')))) continue;
      if (attr.uri || attr.prefix) reject('unsupported', attr.name);
      const name = attr.local;
      const v = attr.value.trim();
      const ref = /^url\(\s*(['"]?)#([\w.-]+)\1\s*\)$/.exec(v);
      if (ref && (name === 'fill' || name === 'stroke' || name === 'clip-path')) {
        if (inClip || gradients.has(tag) || tag === 'stop') reject('unsupported', 'nested reference');
        refs.push({ id: ref[2]!, clip: name === 'clip-path' });
        a[name] = 'url(#' + ref[2] + ')';
      } else {
        checkValue(name, v);
        a[name] = v;
      }
    }
    if (a.id !== undefined) {
      if (ids.has(a.id)) reject('invalid', 'duplicate id');
      ids.set(a.id, tag);
    }
    if (!parent) {
      size = dimensions(a);
      // CSS background-size alone still letterboxes an SVG with a viewBox.
      // Only the stretch variant can override the original aspect policy.
      const box = a.viewBox ?? (size.width && size.height ? '0 0 ' + size.width + ' ' + size.height : undefined);
      if (box && a.preserveAspectRatio !== 'none') stretchRoot = box;
    }
    const frame = {
      tag, fill: a.fill ?? parent?.fill ?? 'black', stroke: a.stroke ?? parent?.stroke ?? 'none',
      inClip, inDefs: tag === 'defs' || !!parent?.inDefs,
    };
    stack.push(frame);
    if (description(tag)) return;
    if (shapes.has(tag) && !inClip && !frame.inDefs) {
      whiteOnly &&= (tag === 'line' || white.test(frame.fill)) && white.test(frame.stroke);
    }
    out.push('<' + tag + (parent ? '' : ' xmlns="' + SVG + '"'));
    for (const [name, v] of Object.entries(a)) {
      out.push(' ' + name + '="' + v.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;') + '"');
    }
    out.push('>');
  });
  parser.on('closetag', () => {
    const tag = stack.pop()!.tag;
    if (!description(tag)) out.push('</' + tag + '>');
  });
  try {
    parser.write(source).close();
    for (const { id, clip } of refs) {
      const target = ids.get(id);
      if (!target || !(clip ? target === 'clipPath' : gradients.has(target))) reject('invalid', 'local reference');
    }
    const encode = (xml: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    const xml = out.join('');
    const url = encode(xml);
    if (!stretchRoot) return { ok: true, url, whiteOnly, ...size };
    // The header has already passed attribute validation and XML escaping.
    const end = xml.indexOf('>');
    const head = xml.slice(0, end).replace(/ (preserveAspectRatio|viewBox)="[^"]*"/g, '');
    const stretchUrl = encode(head + ' viewBox="' + stretchRoot + '" preserveAspectRatio="none"' + xml.slice(end));
    return { ok: true, url, stretchUrl, whiteOnly, ...size };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { ok: false, reason: error.reason, detail: error.detail };
  }
}
