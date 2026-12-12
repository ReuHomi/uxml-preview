/**
 * USS visual properties to CSS.
 *
 * Layout is Yoga's; this file only handles what a box looks like once its
 * rectangle is known. Two rules matter more than the rest:
 *
 *   - `z-index` is never emitted. USS has no such property, and overlap is
 *     decided by sibling order with later siblings on top. The painter nests
 *     elements in tree order, which reproduces that exactly. Emitting a
 *     z-index would silently diverge from Unity the moment anything overlaps.
 *   - `box-sizing: border-box` is emitted unconditionally, because USS behaves
 *     that way with or without a declaration.
 */

import type { NodeId, Warning } from '../model/types';
import type { ComputedStyle, DeclarationLocator } from '../style/resolve';
import { decodeEntities } from '../parser/entities';
import { parseLength } from './values';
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
  const size = fontSize?.kind === 'px' || fontSize?.kind === 'percent' ? fontSize.value : 12;
  // Unity t2-percent.json: percentage font sizes are absolute pixels.
  if (fontSize?.kind === 'percent') out['font-size'] = `${size}px`;
  // Paint cancels letter spacing on advanced-generator spaces and the final
  // character; CSS alone would include those extra gaps.
  for (const property of ['letter-spacing', 'word-spacing']) {
    const parsed = parseLength(value(property) ?? '').length;
    if (parsed?.kind === 'px') out[property] = `${parsed.value * size / 100}px`;
  }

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
  if (image !== undefined && image !== 'none') {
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
