import type { ElementNode, NodeId, Warning } from '../model/types';
import type { ComputedStyle, DeclarationLocator } from '../style/resolve';
import { decodeEntities } from '../parser/entities';
import { isNonVisual } from '../controls/registry';
import { assetPath, imageAsset, MISSING_IMAGE, SCALE_MODE } from './css-map';
import type { CssMapResult, ImageAsset, ResolveAsset } from './css-map';

export interface Foreground {
  asset: ImageAsset | null;
  ratio?: number;
  size: string;
  tint?: string;
}

/**
 * Unity 6000.7 Image reference: the foreground can size the element.
 * A background can coexist with it and must never contribute to measurement.
 * Resolve the former once before allocating Yoga nodes. The host owns URLs.
 */
export function resolveImages(
  root: ElementNode, styles: ReadonlyMap<NodeId, ComputedStyle>,
  resolve: ResolveAsset | undefined, locate: DeclarationLocator, document: Document,
) {
  const byNode = new Map<NodeId, Foreground>();
  const warnings: Warning[] = [];
  const ancestors: ElementNode[] = [];

  function isImage(node: ElementNode): boolean {
    if (node.name.local !== 'Image') return false;
    const prefix = node.name.prefix;
    const key = prefix ? 'xmlns:' + prefix : 'xmlns';
    for (let i = ancestors.length - 1; i >= 0; i--) {
      const binding = ancestors[i]!.attributes.find(a => a.name === key);
      if (binding) return decodeEntities(binding.value) === 'UnityEngine.UIElements';
    }
    return !prefix || prefix === 'ui';
  }

  function read(node: ElementNode, style: ComputedStyle) {
    const attr = (key: string) => node.attributes.find(a => a.name === key);
    const source = attr('source');
    const property = source ? 'source' : '--unity-image';
    const raw = source ? decodeEntities(source.value).trim() : style.get(property)?.value.trim();
    if (!raw || raw === 'none' || raw === 'initial') return;

    function location(name: string) {
      const a = attr(name);
      const origin = style.get(name)?.origin;
      if (!a) return origin ? locate(origin) : {};
      const doc = a.sourceDocument === undefined ? node.sourceDocument : a.sourceDocument;
      return { at: { in: 'uxml' as const, span: a.span }, ...(doc != null && { sourceDocument: doc }) };
    }
    function warn(name: string, message: string, affectsLayout: boolean, invalid = false) {
      warnings.push({
        kind: 'unsupported-property', node: node.id, ...location(name),
        message: name + ': ' + message, reason: invalid ? 'invalid-value' : 'not-rendered',
        subject: { kind: 'property', property: name, affectsLayout },
      });
    }
    const ref = source ? { form: 'url' as const, path: raw } : assetPath(raw);
    if (!ref?.path) {
      warn(property, 'expected url() or resource()', true, true);
      return;
    }
    const { path, form } = ref;
    const result = resolve?.(path, form) ?? null;
    const asset = imageAsset(result);
    const auto = (axis: string) => ['auto', 'initial'].includes(style.get(axis)?.value ?? 'auto');
    const autoWidth = auto('width');
    const autoHeight = auto('height');
    const positive = (n?: number) => n !== undefined && Number.isFinite(n) && n > 0;
    const missing = (autoWidth && !positive(asset?.width)) || (autoHeight && !positive(asset?.height));
    const ratio = missing && autoWidth !== autoHeight && !style.has('aspect-ratio') &&
      positive(asset?.aspectRatio) ? asset?.aspectRatio : undefined;
    const uncertain = missing && !ratio;
    if (result && typeof result === 'object' && 'ok' in result && !result.ok) {
      warn(property, path + ' rejected (' + result.reason + ': ' + result.detail + ')', uncertain);
    } else {
      if (!asset) warnings.push({
        kind: 'asset-unresolved', node: node.id, ...location(property),
        message: property + ': "' + path + '" was not resolved', subject: { kind: 'asset', path, form },
      });
      if (uncertain) warn(property, 'intrinsic size unavailable; layout may differ', true);
      else if ((autoWidth || autoHeight) && node.children.some(child => !isNonVisual(child))) {
        warn(property, 'child elements determine the automatic size', true);
      }
    }

    // Attribute precedence and the default fit mode are preview assumptions.
    // Check both against the mixed-source case in the 6000.7 panel probe.
    const scale = attr('scale-mode');
    const mode = scale ? decodeEntities(scale.value).trim().replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
      : style.get('--unity-image-size')?.value ?? 'scale-to-fit';
    if (!Object.hasOwn(SCALE_MODE, mode)) {
      warn(scale ? 'scale-mode' : '--unity-image-size', 'unknown scale mode ' + mode, false, true);
    }
    const color = attr('tint-color');
    const tint = color ? decodeEntities(color.value) : style.get('--unity-image-tint-color')?.value;
    const size = Object.hasOwn(SCALE_MODE, mode) ? SCALE_MODE[mode]! : 'contain';
    const foreground: Foreground = { asset, size, ...(ratio && { ratio }) };
    if (tint && !/^(white|#fff|#ffffff|#ffffffff)$/i.test(tint)) {
      const key = color ? 'tint-color' : '--unity-image-tint-color';
      const probe = document.createElement('span').style;
      probe.color = tint;
      if (!probe.color) warn(key, 'cannot apply this tint', false);
      else if (asset?.whiteOnly) foreground.tint = tint;
      else if (asset) warn(key, 'requires a white image for preview', false);
    }
    byNode.set(node.id, foreground);
  }

  function visit(node: ElementNode) {
    if (isNonVisual(node)) return;
    ancestors.push(node);
    const style = styles.get(node.id);
    if (style && isImage(node)) read(node, style);
    for (const child of node.children) visit(child);
    ancestors.pop();
  }
  visit(root);
  return { byNode, warnings };
}

export const BACKGROUND_TINT = '-unity-background-image-tint-color';

// Paint into a separate child. A mask on the owner also clips text, borders
// and overlaid children. The layer cannot take pointer input or affect Yoga.
function layer(owner: HTMLElement, kind: 'image' | 'tint'): HTMLElement {
  const el = owner.ownerDocument.createElement('div');
  el.setAttribute('data-uxml-' + kind, '');
  el.style.cssText = 'position:absolute;inset:0;pointer-events:none;border-radius:inherit';
  owner.appendChild(el);
  return el;
}

function mask(el: HTMLElement, url: string, size: string, color: string, position = 'center', repeat = 'no-repeat') {
  el.style.maskImage = url;
  el.style.maskSize = size;
  el.style.maskPosition = position;
  el.style.maskRepeat = repeat;
  el.style.backgroundColor = color;
}

export function paintImages(el: HTMLElement, css: CssMapResult, tint: string | undefined, fg?: Foreground): boolean {
  let applied = false;
  if (tint && css.background?.whiteOnly) {
    const bg = layer(el, 'tint');
    mask(bg, el.style.backgroundImage, el.style.backgroundSize, tint, el.style.backgroundPosition, el.style.backgroundRepeat);
    if (bg.style.backgroundColor && bg.style.maskImage) {
      el.style.removeProperty('background-image');
      applied = true;
    } else bg.remove();
  }
  if (fg) {
    const front = layer(el, 'image');
    const src = fg.size === '100% 100%' ? fg.asset?.stretchUrl ?? fg.asset?.url : fg.asset?.url;
    const url = src ? 'url("' + src + '")' : MISSING_IMAGE;
    if (fg.tint) mask(front, url, fg.size, fg.tint);
    else {
      front.style.backgroundImage = url;
      front.style.backgroundSize = fg.size;
      front.style.backgroundPosition = 'center';
      front.style.backgroundRepeat = 'no-repeat';
    }
  }
  return applied;
}
