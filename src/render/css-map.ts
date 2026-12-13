/**
 * USS visual properties to CSS.
 *
 * Layout is Yoga's; this file only handles what a box looks like once its
 * rectangle is known. Two rules matter more than the rest:
 *
 *   - Without `z-index`, overlap is decided by sibling order with later
 *     siblings on top; the painter nests elements in tree order, which
 *     reproduces that. From 6.7 a `z-index` of 0 or more is emitted as CSS: the
 *     6000.7.0f1 dumps lift a child over its parent's later sibling when no
 *     ancestor has a z-index (m2/zindex.json), and trap it when one has, 0
 *     included (m2/zindex-open.json). A negative one is not emitted: CSS drops
 *     it under every positioned ancestor's background. Unity drops it under the
 *     parent's (zindex-open, zo-neg); how far further is not measured
 *     (probes-0.9.0/zindex-neg-depth.uxml). The painter orders it first among
 *     its siblings instead (`zIndexOf`, paint.ts).
 *   - `box-sizing: border-box` is emitted unconditionally, because USS behaves
 *     that way with or without a declaration.
 */

import type { NodeId, Warning } from '../model/types';
import type { ComputedStyle, DeclarationLocator } from '../style/resolve';
import { decodeEntities } from '../parser/entities';
import { parseLength } from './values';
import { splitValue } from '../style/properties';
import type { SvgResult } from '../svg';

/** Dimensions are the imported asset's natural size, in panel units. */
export interface ImageAsset {
  url: string;
  stretchUrl?: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  /** Set only when the visible paint is white. Tint can then use the alpha channel. */
  whiteOnly?: boolean;
}

export type ResolveAsset = (path: string, form: 'url' | 'resource') => string | ImageAsset | SvgResult | null;

export function imageAsset(result: ReturnType<ResolveAsset>): ImageAsset | null {
  if (!result) return null;
  if (typeof result === 'string') return { url: result };
  return 'url' in result && result.url ? result : null;
}

export const MISSING_IMAGE = 'repeating-linear-gradient(45deg, rgba(255,0,255,0.35) 0 6px, rgba(0,0,0,0) 6px 12px)';

export interface CssMapOptions {
  /**
   * `form` tells `url("...")` apart from `resource("...")` — Unity resolves
   * them differently: `url()` is a path (relative to the project or
   * absolute), `resource()` names an asset inside a Resources folder by its
   * Unity resource path (no extension). A host that ignores `form` and
   * treats every path the same will resolve `resource("foo")` as a literal
   * file path, which silently draws the wrong image whenever a same-named
   * file happens to sit alongside it — or resolves nothing at all.
   */
  resolveAsset?: ResolveAsset | undefined;
  /** Points a value-level warning at the declaration it came from. */
  locate?: DeclarationLocator | undefined;
  /**
   * This style's font size in pixels, resolved against the parent
   * (`resolveFontPx`). A percentage cannot be resolved from one style alone;
   * without it a percentage is painted as pixels, as 6000.0 and 6000.3 read it.
   */
  fontPx?: number | undefined;
}

export interface CssMapResult {
  background?: ImageAsset;
  declarations: Record<string, string>;
  warnings: Warning[];
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

const FONT_STYLE: Readonly<Record<string, { weight: string; style: string }>> = {
  normal: { weight: 'normal', style: 'normal' },
  bold: { weight: 'bold', style: 'normal' },
  italic: { weight: 'normal', style: 'italic' },
  'bold-and-italic': { weight: 'bold', style: 'italic' },
};

const VERTICAL: Readonly<Record<string, string>> = {
  upper: 'flex-start',
  middle: 'center',
  lower: 'flex-end',
};

const HORIZONTAL: Readonly<Record<string, string>> = {
  left: 'flex-start',
  center: 'center',
  right: 'flex-end',
};

/**
 * `-unity-background-scale-mode` to `background-size`.
 *
 * Unity's `ScaleMode` has exactly these three values, and CSS happens to have a
 * keyword for each: fill the box regardless of aspect, cover it and crop, or fit
 * inside it. The names are the only part CSS shares — the semantics line up, the
 * spelling does not.
 *
 * **Unverified against Unity.** A layout dump reports rectangles, and which part
 * of a texture ends up inside a rectangle is not a rectangle, so nothing in the
 * golden set can judge this. Scheduled for the Step 6 eye check (S1 plan §1,
 * criterion 3) rather than left to look settled.
 */
export const SCALE_MODE: Readonly<Record<string, string>> = {
  'stretch-to-fill': '100% 100%',
  'scale-and-crop': 'cover',
  'scale-to-fit': 'contain',
};

/**
 * Unity's default when nothing declares one.
 *
 * Also unverified, and it matters more than the mapping: it applies to every
 * background image nobody wrote a scale mode for.
 */
const DEFAULT_SCALE_MODE = 'stretch-to-fill';

/**
 * `url("project://...")` or `resource("...")` to its form and bare path.
 *
 * Deps/Effects: decodes XML entities before parsing the wrapper. A value from
 * a `<Style src>`-loaded .uss file never has any (that file was never XML),
 * but a value from an inline `style="…"` attribute is parsed straight from
 * the raw XML source (`inlineDeclarations` in style/resolve.ts) and can still
 * carry `&apos;`/`&amp;`/`&quot;`. Decoding after the regex would be too late:
 * `&apos;` doesn't match `(["']?)`, so the quote wrapper would be read as part
 * of the path instead of stripped from it.
 */
export function assetPath(value: string): { form: 'url' | 'resource'; path: string } | null {
  // Must decode before this regex runs, not after: the quote group
  // `(["']?)` matches a literal apostrophe, not the four characters
  // `&apos;`, so an undecoded entity slips past it into the captured path.
  const match = /^(url|resource)\(\s*(["']?)(.*?)\2\s*\)$/.exec(decodeEntities(value).trim());
  return match === null ? null : { form: match[1] as 'url' | 'resource', path: match[3]! };
}

type Gradient =
  | { kind: 'linear' | 'radial'; css: string; stops: number }
  | { kind: 'unreadable'; problem: string };

/** Splits at commas that are not inside parentheses. */
function topLevelCommas(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim().replace(/\s+/g, ' '));
}

// Unity 6000.7.0f1, m2/box-shadow*.json. CSS defaults to currentColor.
// Unity uses opaque black and rejects the entire list after a second shadow.
function shadowCss(value: string): string | null {
  if (value === 'none' || value === 'initial') return 'none';
  if (topLevelCommas(value).length !== 1) return null;
  const parts = splitValue(value);
  const inset = parts[0] === 'inset';
  if (inset) parts.shift();
  let color = 'black';
  if (isColor(parts[0] ?? '')) color = parts.shift()!;
  else if (isColor(parts[parts.length - 1] ?? '')) color = parts.pop()!;
  if (parts.length < 2 || parts.length > 4) return null;
  if (!parts.every(p => p === '0' || /^-?(?:\d+\.?\d*|\.\d+)px$/.test(p))) return null;
  if (parts[2] !== undefined && parseFloat(parts[2]) < 0) return null;
  return (inset ? 'inset ' : '') + parts.join(' ') + ' ' + color;
}

const SIDES_V = new Set(['top', 'bottom']);
const SIDES_H = new Set(['left', 'right']);
/**
 * USS color keywords, Unity 6.7 manual "USS color keywords" (148 names, read 2026-12-12):
 * https://docs.unity.com/en-us/engine/6000.7/manual/uitoolkits/uielements/uie-uss/properties/color-keywords
 */
const COLOR_KEYWORDS = new Set([
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black',
  'blanchedalmond', 'blue', 'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse',
  'chocolate', 'coral', 'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue', 'darkcyan',
  'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki', 'darkmagenta', 'darkolivegreen',
  'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen', 'darkslateblue',
  'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink', 'deepskyblue',
  'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen', 'gainsboro',
  'ghostwhite', 'gold', 'gray', 'green', 'goldenrod', 'greenyellow', 'grey', 'honeydew', 'hotpink',
  'indianred', 'indigo', 'ivory', 'khaki', 'lavender', 'lavenderblush', 'lawngreen', 'lemonchiffon',
  'lightblue', 'lightcoral', 'lightcyan', 'lightgoldenrodyellow', 'lightgray', 'lightgreen',
  'lightgrey', 'lightpink', 'lightsalmon', 'lightseagreen', 'lightskyblue', 'lightslategray',
  'lightslategrey', 'lightsteelblue', 'lightyellow', 'lime', 'limegreen', 'linen', 'magenta',
  'maroon', 'mediumaquamarine', 'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen',
  'mediumslateblue', 'mediumspringgreen', 'mediumturquoise', 'mediumvioletred', 'midnightblue',
  'mintcream', 'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab',
  'orange', 'orangered', 'orchid', 'palegoldenrod', 'palegreen', 'paleturquoise', 'palevioletred',
  'papayawhip', 'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple', 'rebeccapurple', 'red',
  'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen', 'seashell', 'sienna',
  'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow', 'springgreen', 'steelblue',
  'tan', 'teal', 'thistle', 'tomato', 'transparent', 'turquoise', 'violet', 'wheat', 'white',
  'whitesmoke', 'yellow', 'yellowgreen',
]);
const NUMBER = /^-?(\d+\.?\d*|\.\d+)$/;

/** A color a gradient stop may hold: a keyword, #hex (3, 4, 6, 8), rgb() of 3 numbers or rgba() of 4. */
function isColor(text: string): boolean {
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(text)) return true;
  const fn = /^(rgba?)\(([^()]*)\)$/i.exec(text);
  if (fn !== null) {
    const args = fn[2]!.split(',').map((x) => x.trim());
    return args.length === (fn[1]!.toLowerCase() === 'rgba' ? 4 : 3) && args.every((x) => NUMBER.test(x));
  }
  return COLOR_KEYWORDS.has(text.toLowerCase());
}
const STOP_POSITION = /^-?(\d+\.?\d*|\.\d+)(%|px)$/;

/** The integer `z-index` of a style; 0 for `auto`, unset or a value that is not an integer. */
export function zIndexOf(style: ComputedStyle): number {
  const raw = style.get('z-index')?.value?.trim();
  return raw !== undefined && /^-?\d+$/.test(raw) ? Number(raw) : 0;
}

/**
 * Purpose:      give every stop an explicit % position by the CSS rule (first 0%,
 *               last 100%, a position below an earlier one is raised to it, runs
 *               without one are spread evenly between their neighbours).
 * Ensures:      null when a stop has a px position: that needs the element size,
 *               and Unity's handling of it is unmeasured.
 */
function placeStops(stops: readonly string[]): string[] | null {
  const colors: string[] = [];
  const at: Array<number | null> = [];
  for (const stop of stops) {
    const split = stop.endsWith(')') ? -1 : stop.lastIndexOf(' ');
    const position = split < 0 ? null : stop.slice(split + 1);
    if (position !== null && !position.endsWith('%')) return null;
    colors.push(split < 0 ? stop : stop.slice(0, split));
    at.push(position === null ? null : Number.parseFloat(position));
  }
  if (at[0] === null) at[0] = 0;
  if (at[at.length - 1] === null) at[at.length - 1] = 100;
  let max = -Infinity;
  for (let i = 0; i < at.length; i++) {
    if (at[i] !== null) { max = Math.max(max, at[i]!); at[i] = max; }
  }
  for (let i = 1; i < at.length; i++) {
    if (at[i] !== null) continue;
    let j = i;
    while (at[j] === null) j++;
    const from = at[i - 1]!;
    const step = (at[j]! - from) / (j - i + 1);
    for (let k = i; k < j; k++) at[k] = from + step * (k - i + 1);
  }
  return colors.map((color, i) => `${color} ${Math.round(at[i]! * 1000) / 1000}%`);
}

const RADIAL_SHAPES = new Set(['ellipse', 'circle']);
const RADIAL_EXTENTS = new Set(['closest-side', 'closest-corner', 'farthest-side', 'farthest-corner']);
const POSITION_KEYWORDS = new Set(['top', 'right', 'bottom', 'left', 'center']);

/**
 * Purpose:      the first part of a radial-gradient(): `true` for a shape/extent/position
 *               head the Unity 6.7 manual lists, `false` when the part is a color stop,
 *               otherwise why it is not readable.
 * Manual ("Set background images", read 2026-12-12): shape ellipse (circle), extent
 * closest-side | closest-corner | farthest-side | farthest-corner, `at <position>` of one or
 * two keywords or percentages. Explicit radii are not listed.
 */
function radialHead(head: string): boolean | string {
  const words = head.split(' ');
  const first = words[0] ?? '';
  if (!RADIAL_SHAPES.has(first) && !RADIAL_EXTENTS.has(first) && first !== 'at') {
    // A length or number first is a radius, which the manual does not list.
    if (/^-?[\d.]/.test(first)) return `"${head}" gives a radius; the Unity 6.7 manual lists only shape, extent and position`;
    return isColor(words.slice(0, -1).join(' ') || first) || isColor(head) ? false
      : `"${head}" is not a shape (ellipse, circle), an extent or "at <position>"`;
  }
  const at = words.indexOf('at');
  const before = at < 0 ? words : words.slice(0, at);
  const position = at < 0 ? [] : words.slice(at + 1);
  const shapes = before.filter((w) => RADIAL_SHAPES.has(w));
  const extents = before.filter((w) => RADIAL_EXTENTS.has(w));
  if (shapes.length > 1 || extents.length > 1 || shapes.length + extents.length !== before.length) {
    return `"${head}" is not a shape (ellipse, circle) with an optional extent`;
  }
  if (at >= 0 && (position.length < 1 || position.length > 2
    || !position.every((w) => POSITION_KEYWORDS.has(w) || /^-?(\d+\.?\d*|\.\d+)%$/.test(w)))) {
    return `"${head}" is not "at" with one or two position keywords or percentages`;
  }
  return true;
}

/**
 * Purpose:      a gradient function in background-image -> what to draw, or
 *               why not. `null` when the value is not a gradient function.
 * Ensures:      `css` is the value with whitespace normalized; nothing else
 *               changes, because the Unity 6.7 manual says the grammar
 *               follows CSS, except that past four stops every stop is placed
 *               first and only the first four are kept, as Unity does. Only the forms that manual lists are accepted.
 */
export function readGradient(value: string): Gradient | null {
  const match = /^([a-z-]+)\((.*)\)$/is.exec(value.trim());
  if (match === null) return null;
  const name = match[1]!.toLowerCase();
  if (name === 'repeating-linear-gradient' || name === 'repeating-radial-gradient') {
    return { kind: 'unreadable', problem: `${name}() is not in the Unity 6.7 manual` };
  }
  if (name !== 'linear-gradient' && name !== 'radial-gradient') return null;
  const kind = name === 'linear-gradient' ? 'linear' : 'radial';

  const parts = topLevelCommas(match[2]!);
  const head = parts[0] ?? '';
  let direction: string | null = null;
  if (kind === 'radial') {
    const problem = radialHead(head);
    if (problem === false) direction = null;
    else if (problem === true) direction = head;
    else return { kind: 'unreadable', problem };
  } else if (/^-?(\d+\.?\d*|\.\d+)(deg|turn|rad|grad)$/.test(head)) direction = head;
  else if (/^to\b/.test(head)) {
    const sides = head.split(' ').slice(1);
    const v = sides.filter((x) => SIDES_V.has(x));
    const h = sides.filter((x) => SIDES_H.has(x));
    if (sides.length < 1 || sides.length > 2 || v.length > 1 || h.length > 1 || v.length + h.length !== sides.length) {
      return { kind: 'unreadable', problem: `"${head}" is not a side or corner` };
    }
    direction = head;
  } else if (/^-?[\d.]/.test(head)) {
    return { kind: 'unreadable', problem: `"${head}" is not an angle with a unit (deg, turn, rad, grad)` };
  }

  const stops = direction === null ? parts : parts.slice(1);
  if (stops.length < 2) return { kind: 'unreadable', problem: 'a gradient needs at least two color stops' };
  for (const stop of stops) {
    const split = stop.endsWith(')') ? -1 : stop.lastIndexOf(' ');
    const color = split < 0 ? stop : stop.slice(0, split);
    const position = split < 0 ? null : stop.slice(split + 1);
    if (!isColor(color)) return { kind: 'unreadable', problem: `"${stop}" is not a color with an optional % or px position` };
    if (position !== null && !STOP_POSITION.test(position)) {
      return { kind: 'unreadable', problem: `"${position}" is not a % or px stop position` };
    }
  }
  if (stops.length <= 4) return { kind, css: `${name}(${parts.join(', ')})`, stops: stops.length };
  // Measured 2026-12-12 (6000.7.0f1, m2/gradient-five.json): Unity places all the stops
  // first, then keeps the first four ("BackgroundGradient has 5 stops; only the first 4
  // are kept"); computed style `red 0%, yellow 25%, green 50%, blue 75%`.
  const kept = placeStops(stops)?.slice(0, 4) ?? stops.slice(0, 4);
  return { kind, css: `${name}(${[...(direction === null ? [] : [direction]), ...kept].join(', ')})`, stops: stops.length };
}

/**
 * Purpose:      one element's computed style -> CSS declarations.
 * Deps/Effects: calls `resolveAsset` for background images; warnings are
 *               returned rather than thrown so one bad property cannot take
 *               down the render.
 */
export function toCss(
  style: ComputedStyle,
  node: NodeId,
  options: CssMapOptions = {},
): CssMapResult {
  const out: Record<string, string> = {};
  let background: ImageAsset | null = null;
  const warnings: Warning[] = [];
  const value = (property: string): string | undefined => style.get(property)?.value;

  /**
   * Value-level only. Whether a property is USS at all, or drawn at all, is
   * judged once per declaration in the cascade (style/registry.ts), never here
   * per element.
   */
  const warn = (
    kind: Warning['kind'],
    message: string,
    detail: Pick<Warning, 'reason' | 'subject'> = {},
  ): void => {
    const property =
      detail.subject?.kind === 'property'
        ? detail.subject.property
        : detail.subject?.kind === 'asset'
          ? 'background-image'
          : undefined;
    const from = property === undefined ? undefined : style.get(property);
    // Reported where it was declared, never again on each descendant.
    if (from?.origin.kind === 'inherited') return;
    warnings.push({
      kind,
      message,
      node,
      ...detail,
      ...(from === undefined ? {} : (options.locate?.(from.origin) ?? {})),
    });
  };
  const about = (property: string, v = value(property)): Pick<Warning, 'subject'> => ({
    subject: { kind: 'property', property, ...(v === undefined ? {} : { value: v }) },
  });

  // USS sizes are always border-box, declaration or not.
  out['box-sizing'] = 'border-box';

  const shadow = value('box-shadow');
  if (shadow !== undefined) {
    const css = shadowCss(shadow);
    if (css !== null) out['box-shadow'] = css;
    else {
      const list = topLevelCommas(shadow).length > 1;
      warn('unsupported-property', list
        ? 'box-shadow: Unity 6.7 accepts one shadow only. The preview ignores this list.'
        : 'box-shadow: the preview needs two to four pixel lengths and an optional color.', {
        reason: 'invalid-value', ...about('box-shadow'),
      });
    }
  }

  const passthrough = [
    'background-color',
    'color',
    'opacity',
    'visibility',
    'white-space',
    'text-overflow',
    'cursor',
    'font-size',
    'transform-origin',
  ];
  for (const property of passthrough) {
    const v = value(property);
    if (v !== undefined) out[property] = v;
  }

  const fontSize = parseLength(value('font-size') ?? '12px').length;
  const size = options.fontPx ?? (fontSize?.kind === 'px' || fontSize?.kind === 'percent' ? fontSize.value : 12);
  // Measured 2026-12-12 (6000.7.0f1, m2/godot-font-size-percent.json): a percentage
  // is of the parent size. Paint the same pixels the layout measured.
  if (fontSize?.kind === 'percent') out['font-size'] = `${size}px`;
  // Paint cancels letter spacing on advanced-generator spaces and the final
  // character; CSS alone would include those extra gaps.
  for (const property of ['letter-spacing', 'word-spacing']) {
    const parsed = parseLength(value(property) ?? '').length;
    if (parsed?.kind === 'px') out[property] = `${parsed.value * size / 100}px`;
  }

  // USS 6.7 (m2/zindex.json): see the file header. An explicit 0 is written too: it
  // starts a stacking context in Unity as in CSS (m2/zindex-open.json, zo-zero).
  const z = zIndexOf(style);
  if (z > 0 || (z === 0 && /^-?\d+$/.test(value('z-index')?.trim() ?? ''))) out['z-index'] = String(z);
  if (value('display') === 'none') out['display'] = 'none';
  if (value('overflow') === 'hidden') out['overflow'] = 'hidden';

  for (const side of SIDES) {
    const width = value(`border-${side}-width`);
    if (width !== undefined && width !== '0') {
      const { length, problem } = parseLength(width);
      if (length === null || length.kind !== 'px') {
        // Layout owns parse problems, including the inline unityEffect rule.
        if (problem === undefined) {
          warn(
            'unsupported-property',
            `border-${side}-width: "${width}" is not a pixel length; ignored`,
            { reason: 'invalid-value', ...about(`border-${side}-width`) },
          );
        }
      } else {
        out[`border-${side}-width`] = `${length.value}px`;
        // USS draws solid borders only, so the style is not read from anywhere.
        out[`border-${side}-style`] = 'solid';
      }
    }
    const color = value(`border-${side}-color`);
    if (color !== undefined) out[`border-${side}-color`] = color;

    const padding = value(`padding-${side}`);
    if (padding !== undefined && padding !== '0') out[`padding-${side}`] = padding;
  }

  for (const corner of [
    'top-left',
    'top-right',
    'bottom-right',
    'bottom-left',
  ] as const) {
    const radius = value(`border-${corner}-radius`);
    if (radius !== undefined) out[`border-${corner}-radius`] = radius;
  }

  const fontStyle = value('-unity-font-style');
  if (fontStyle !== undefined) {
    const mapped = FONT_STYLE[fontStyle];
    if (mapped === undefined) {
      warn('unsupported-property', `-unity-font-style: "${fontStyle}" ignored`, {
        reason: 'invalid-value',
        ...about('-unity-font-style'),
      });
    } else {
      out['font-weight'] = mapped.weight;
      out['font-style'] = mapped.style;
    }
  }

  const align = value('-unity-text-align');
  if (align !== undefined) {
    // USS combines both axes into one keyword, e.g. `middle-center`.
    const [vertical, horizontal] = align.split('-');
    const alignItems = VERTICAL[vertical ?? ''];
    const justify = HORIZONTAL[horizontal ?? ''];
    if (alignItems === undefined || justify === undefined) {
      warn('unsupported-property', `-unity-text-align: "${align}" ignored`, {
        reason: 'invalid-value',
        ...about('-unity-text-align'),
      });
    } else {
      out['align-items'] = alignItems;
      out['justify-content'] = justify;
    }
  }

  const transforms: string[] = [];
  const translate = value('translate');
  if (translate !== undefined) transforms.push(`translate(${translate.replace(/\s+/, ', ')})`);
  const rotate = value('rotate');
  if (rotate !== undefined) transforms.push(`rotate(${rotate})`);
  const scale = value('scale');
  if (scale !== undefined) transforms.push(`scale(${scale.replace(/\s+/, ', ')})`);
  if (transforms.length > 0) out['transform'] = transforms.join(' ');

  const image = value('background-image');
  const gradient = image === undefined ? null : readGradient(image);
  if (gradient !== null) {
    // USS (Unity 6.7 manual, "Set background images"): linear-gradient() is a
    // background-image value from 6.7 and follows the CSS grammar. Measured
    // 2026-12-12 on 6000.7.0f1: tests/layout/unity/6000.7.0f1/m2/gradient*.json.
    if (gradient.kind === 'linear' || gradient.kind === 'radial') {
      // Measured (m2/gradient-radial*.json): radial-gradient() matches CSS, the
      // default extent farthest-corner included, and `circle` stays a circle
      // although the manual says it is coerced to an ellipse.
      out['background-image'] = gradient.css;
      // Measured 2026-12-12 (m2/gradient.json): Unity fills the whole element rect
      // once, under a transparent border, and neither background-size nor the
      // tint colour changes a gradient.
      out['background-origin'] = 'border-box';
      out['background-repeat'] = 'no-repeat';
      // Measured 2026-10-15 (tests/contract-060/value-judgements.test.ts):
      // 6000.0.40f1 and 6000.3.25f1 draw their warning icon for this value.
      warn('unsupported-property', gradient.kind === 'linear'
        ? `background-image: linear-gradient() needs Unity 6.7+; 6000.0 and 6000.3 show their warning icon instead`
        : `background-image: radial-gradient() needs Unity 6.7+`, {
        reason: 'version-dependent', ...about('background-image'),
      });
      if (gradient.stops > 4) {
        warn('unsupported-property', `background-image: ${gradient.stops} color stops; Unity 6.7 keeps the first four and drops the rest, and so does this preview`, {
          reason: 'invalid-value', ...about('background-image'),
        });
      }
    } else if (gradient.kind === 'unreadable') {
      warn('unsupported-property', `background-image: "${image}" ignored; ${gradient.problem}`, {
        reason: 'invalid-value', ...about('background-image'),
      });
    }
  } else if (image !== undefined && image !== 'none') {
    const asset = assetPath(image);
    if (asset === null) {
      // Not an asset this host failed to find — `linear-gradient()` and the
      // like are not asset references at all, so asset-unresolved would send
      // the host looking for a file that does not exist.
      // Measured 2026-10-15: tests/layout/unity/probes-0.6.0;
      // dumps: tests/layout/unity/<version>/probe-editor.
      warn('unsupported-property', `background-image: "${image}" is not an asset reference; Unity shows its warning icon instead`, {
        reason: 'not-uss',
        ...about('background-image'),
      });
    } else {
      const { form, path } = asset;
      const result = options.resolveAsset?.(path, form) ?? null;
      background = imageAsset(result);
      if (background === null) {
        // A checkerboard rather than nothing: a missing image that leaves no
        // trace is indistinguishable from an element that was never drawn.
        out['background-image'] = MISSING_IMAGE;
        if (result && typeof result !== 'string' && 'ok' in result && !result.ok) {
          warn('unsupported-property', `background-image: "${path}" (${result.reason}: ${result.detail})`, {
            reason: 'not-rendered', ...about('background-image'),
          });
        } else warn('asset-unresolved', `background-image: "${path}" was not resolved`, {
          subject: { kind: 'asset', path, form },
        });
      } else {
        out['background-repeat'] = value('background-repeat') ?? 'no-repeat';
        out['background-position'] = value('background-position') ?? 'center';

        // `background-size` is a USS property since 6000.0 (Unity's reference
        // table), and `-unity-background-scale-mode` the older spelling of the
        // same idea. An explicit size wins over the mode we derive; which one
        // Unity lets win when both are written is unmeasured.
        const declared = value('background-size');
        const mode = value('-unity-background-scale-mode') ?? DEFAULT_SCALE_MODE;
        const mapped = SCALE_MODE[mode];
        if (mapped === undefined) {
          warn(
            'unsupported-property',
            `-unity-background-scale-mode: "${mode}" ignored; ` +
              `expected one of ${Object.keys(SCALE_MODE).join(', ')}`,
            { reason: 'invalid-value', ...about('-unity-background-scale-mode', mode) },
          );
        }
        out['background-size'] = declared ?? mapped ?? SCALE_MODE[DEFAULT_SCALE_MODE]!;
        const src = out['background-size'] === '100% 100%' ? background.stretchUrl ?? background.url : background.url;
        out['background-image'] = `url("${src}")`;
      }
    }
  }

  return { declarations: out, warnings, ...(background && { background }) };
}
