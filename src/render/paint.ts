/**
 * Painting: Yoga rectangles to DOM.
 *
 * The DOM mirrors the element tree rather than being flattened. Nesting buys
 * two things for free that a flat list would have to reimplement: `overflow:
 * hidden` clips descendants, and painting order follows document order, so a
 * later sibling covers an earlier one — which is how USS decides overlap
 * without z-index. An integer z-index is a CSS z-index (css-map.ts), negative
 * values included; the panel root is the stacking context they stop at.
 *
 * Each element carries `data-uxml-node`, so a click can be traced back to a
 * model node. Phase 8 needs that, and retrofitting it would mean rewriting
 * this file.
 */

import type { Theme } from '../controls/theme';
import type { ElementNode, NodeId, Warning } from '../model/types';
import { rawAttribute } from '../model/attributes';
import type { ComputedStyle } from '../style/resolve';
import type { LayoutBox, LayoutPart } from '../layout/types';
import { childrenSizeText, hasVisualChildren, INNER_TEXT_INPUT, isCheckedInFile, resolveControl } from '../controls/registry';
import { decodeEntities } from '../parser/entities';
import { toCss } from './css-map';
import type { CssMapOptions } from './css-map';
import { BACKGROUND_TINT, paintImages } from './images';
import type { Foreground } from './images';
import { fontList } from './measure';
import { createTextPainter } from './paint-text';
import type { TextPaintOptions } from './paint-text';
import { INITIAL, parseLength, resolveFontPx } from './values';

export const NODE_ATTRIBUTE = 'data-uxml-node';

/**
 * Marks an element a control built rather than one the file asked for, and
 * carries Unity's name for it.
 *
 * Deliberately not `data-uxml-node`: these have no node. An editor that traced
 * a click back through the node attribute would get an id that belongs to
 * something else, and would then offer to edit the wrong element. Here it finds
 * a different attribute and can say "this part is not yours to change".
 */
export const PART_ATTRIBUTE = 'data-uxml-part';

/** The element whose control built a part. Lets a click land on its owner. */
export const PART_OWNER_ATTRIBUTE = 'data-uxml-part-owner';

export interface PaintResult {
  appliedTint: (warning: Warning) => boolean;
  warnings: Warning[];
  /** Painted element per model node, for hit-testing and for tests. */
  elements: Map<NodeId, HTMLElement>;
}

export interface PaintOptions extends CssMapOptions, TextPaintOptions {
  images?: ReadonlyMap<NodeId, Foreground>;
  checkedNodes?: ReadonlySet<NodeId>;
}

/** A painted box that others are placed in. */
interface Frame {
  el: HTMLElement;
  box: LayoutBox;
  border: { left: number; top: number };
}

/**
 * The left and top border widths of a box that others are placed in, in pixels.
 *
 * Yoga measures a child from the parent's *border box* origin. CSS measures an
 * absolutely-positioned child from its parent's *padding box* — inside the
 * border — so the border has to come back out of the number, or the browser
 * counts it twice and every descendant of a bordered element sits too far in.
 */
function borderOrigin(style: ComputedStyle | undefined): Frame['border'] {
  const read = (property: string): number => {
    const text = style?.get(property)?.value ?? INITIAL[property] ?? '0';
    const { length } = parseLength(text);
    return length !== null && length.kind === 'px' ? length.value : 0;
  };
  return { left: read('border-left-width'), top: read('border-top-width') };
}

/**
 * Yoga reports panel coordinates; a nested absolute box wants its parent's
 * frame, so the parent's origin — and its border, see borderOrigin — is
 * subtracted back out. The panel root has no parent and sits at zero.
 */
function placeBox(el: HTMLElement, box: LayoutBox, parent: Frame | null, css: Record<string, string>): void {
  const declarations: Record<string, string> = {
    position: 'absolute',
    left: `${parent === null ? 0 : box.left - parent.box.left - parent.border.left}px`,
    top: `${parent === null ? 0 : box.top - parent.box.top - parent.border.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    margin: '0',
    ...css,
  };
  for (const [property, value] of Object.entries(declarations)) {
    el.style.setProperty(property, value);
  }
}

/** Whether the document's own USS set the property, rather than the theme or nobody. */
function isAuthor(style: ComputedStyle, property: string): boolean {
  const origin = style.get(property)?.origin;
  return origin?.kind === 'rule' || origin?.kind === 'inline';
}

/** tests/contract-070/e2-editor-checkbox.test.ts: box colours from docs/design/0.7.0-bundle-E-shots/unity-editor-c07-Toggle.png. */
function styleEditorCheckbox(partEl: HTMLElement, part: LayoutPart): void {
  if (!isAuthor(part.style, 'background-color')) partEl.style.setProperty('background-color', '#2a2a2a');
  const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
  if (!corners.some((corner) => isAuthor(part.style, `border-${corner}-radius`))) {
    partEl.style.borderRadius = '2px';
  }
  for (const corner of corners) {
    const property = `border-${corner}-radius`;
    if (!isAuthor(part.style, property)) partEl.style.setProperty(property, '2px');
  }
  partEl.style.setProperty('box-shadow', 'inset 0 1px 0 0 #0d0d0d, inset 1px 0 0 0 #212121, inset -1px 0 0 0 #212121, inset 0 -1px 0 0 #212121');
}

/**
 * e-toggle.json: Unity's built-in check/d_toggle_on textures are not
 * loadable assets here. Substitute a mark without an asset warning.
 */
function drawCheckMark(document: Document, partEl: HTMLElement, part: LayoutPart, theme: Theme | undefined): void {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.style.display = 'block';
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M5 12 L10 17 L19 6');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', isAuthor(part.style, BACKGROUND_TINT)
    ? part.style.get(BACKGROUND_TINT)!.value
    : theme === 'editor' ? '#eeeeee' : part.style.get(BACKGROUND_TINT)?.value ?? '#323232');
  path.setAttribute('stroke-width', '2.5');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  partEl.appendChild(svg);
}

/**
 * Purpose:      build the DOM for one laid-out document under `container`.
 * Deps/Effects: replaces the container's children. The caller owns disposal.
 * Requires:     `boxes` must come from a layout of this same tree.
 */
export function paint(
  root: ElementNode,
  boxes: ReadonlyMap<NodeId, LayoutBox>,
  parts: ReadonlyMap<NodeId, readonly LayoutPart[]>,
  styles: ReadonlyMap<NodeId, ComputedStyle>,
  container: HTMLElement,
  options: PaintOptions,
): PaintResult {
  const warnings: Warning[] = [];
  const elements = new Map<NodeId, HTMLElement>();
  // One rule can match both white and multicolor icons. Keep its warning
  // unless every use of that declaration could be painted.
  const tints = new Map<string, boolean>();
  const tintKey = (w: Pick<Warning, 'at' | 'sourceDocument'>) => JSON.stringify([w.sourceDocument, w.at]);

  const paintText = createTextPainter(options);

  function build(node: ElementNode, parent: Frame | null, parentFontPx: number): HTMLElement | null {
    const box = boxes.get(node.id);
    // Not laid out. Every element gets a box now, including controls with no
    // renderer of their own, so this means a descendant of a text-drawing
    // control — Yoga measures those as leaves and never reaches their children.
    if (box === undefined) return null;

    const el = options.document.createElement('div');
    el.setAttribute(NODE_ATTRIBUTE, String(node.id));

    const style = styles.get(node.id) ?? new Map();
    // USS 6.7: a percentage font size is of the parent's (same resolver as layout).
    const fontPx = resolveFontPx(style.get('font-size'), parentFontPx);
    const css = toCss(style, node.id, { ...options, fontPx });
    warnings.push(...css.warnings);

    placeBox(el, box, parent, css.declarations);

    const { spec } = resolveControl(node);
    const text = rawAttribute(node, 'text');
    const drawsText = spec.hasText && text !== undefined && text.length > 0;
    const tint = style.get(BACKGROUND_TINT);
    if (css.background?.url.startsWith('data:image/svg+xml') && style.get('overflow')?.value === 'hidden'
        && hasVisualChildren(node)) {
      warnings.push({
        kind: 'unsupported-property', reason: 'not-rendered', node: node.id,
        subject: { kind: 'property', property: 'overflow', affectsLayout: false },
        message: 'The preview uses a box clip. A Unity vector background can clip children to its shape.',
      });
    }
    // Text painting can replace the contents of the element. Keep its native
    // background and the coverage warning until it has a separate text layer.
    const applied = paintImages(el, css, drawsText ? undefined : tint?.value, options.images?.get(node.id));
    if (tint && options.locate) {
      const location = options.locate(tint.origin);
      if (location.at) {
        const key = tintKey(location);
        tints.set(key, applied && tints.get(key) !== false);
      }
    }

    if (drawsText) paintText(el, decodeEntities(text), style, css, fontPx);
    if (!drawsText || childrenSizeText(node)) {
      // Match Yoga's file-child host: owner when declared, otherwise the last
      // non-text part. All parts are appended before the file children.
      const owner: Frame = { el, box, border: borderOrigin(style) };
      let childHost = owner;
      const builtParts: Frame[] = [];
      for (const part of parts.get(node.id) ?? []) {
        const partParent = part.parent === null || part.parent === undefined
          ? owner : builtParts[part.parent] ?? owner;
        const partEl = options.document.createElement('div');
        partEl.setAttribute(PART_ATTRIBUTE, part.name);
        partEl.setAttribute(PART_OWNER_ATTRIBUTE, String(node.id));

        const partFontPx = resolveFontPx(part.style.get('font-size'), fontPx);
        const partCss = toCss(part.style, node.id, { ...options, fontPx: partFontPx });
        warnings.push(...partCss.warnings);
        placeBox(partEl, part.box, partParent, partCss.declarations);
        // Parts that host text inherit the same author font as their text leaf.
        const partFont = options.fonts?.get(part.style);
        if (partFont !== undefined) partEl.style.fontFamily = fontList(partFont.family);

        if (node.name.local === 'Toggle' && part.name === 'unity-checkmark') {
          if (options.theme === 'editor') styleEditorCheckbox(partEl, part);
          if (options.checkedNodes?.has(node.id) ?? isCheckedInFile(node)) {
            drawCheckMark(options.document, partEl, part, options.theme);
          }
        }

        partParent.el.appendChild(partEl);
        const frame: Frame = { el: partEl, box: part.box, border: borderOrigin(part.style) };
        builtParts.push(frame);
        if (part.text !== undefined) {
          paintText(partEl, part.text, part.style, partCss, partFontPx,
            part.name === INNER_TEXT_INPUT);
          // Unity evidence: 6000.3.25f1/{probe-panel,probe-editor-070}/
          // c07-TextField.json: multiline value newlines survive NoWrap.
          if (part.name === INNER_TEXT_INPUT) {
            partEl.style.whiteSpace = part.style.get('white-space')?.value === 'normal' ? 'pre-wrap' : 'pre';
          }
        } else if (spec.fileChildrenHost !== 'owner') {
          childHost = frame;
        }
      }

      // Appended in document order: later siblings paint on top, which is how
      // USS orders overlap. z-index is CSS z-index (css-map.ts).
      for (const child of node.children) {
        const childEl = build(child, childHost, fontPx);
        if (childEl !== null) childHost.el.appendChild(childEl);
      }
    }

    elements.set(node.id, el);
    return el;
  }

  container.replaceChildren();
  const rootEl = build(root, null, 12);
  if (rootEl !== null) {
    rootEl.style.setProperty('position', 'relative');
    // The panel is one stacking context: a negative z-index stops at the panel
    // instead of falling under the host page (m2/zindex-neg-depth.json).
    rootEl.style.setProperty('isolation', 'isolate');
    container.appendChild(rootEl);
  }

  return { warnings, elements, appliedTint: w => w.reason === 'not-rendered' &&
    w.subject?.kind === 'property' && w.subject.property === BACKGROUND_TINT && tints.get(tintKey(w)) === true };
}
