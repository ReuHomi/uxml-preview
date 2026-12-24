/**
 * The Yoga bridge.
 *
 * Builds the Yoga tree for a document, runs it, and turns the result into panel
 * coordinates. What a style means to Yoga is in style-to-yoga.ts, and what a
 * control does to its parts after a layout is in control-passes.ts.
 *
 * Nodes are WebAssembly handles and are not garbage collected. Every node this
 * module creates is owned by the LayoutTree that created it and freed by
 * `LayoutTree.dispose` (or freed here if construction throws). `liveNodeCount`
 * exists so a test can prove that happens: Yoga's own instance counter is not
 * exposed by the JS bindings.
 */

import { loadYoga, Direction, MeasureMode, PositionType } from 'yoga-layout/load';
import type { Node as YogaNode, Yoga } from 'yoga-layout/load';

import {
  childrenSizeText, hasVisualChildren, INNER_TEXT_INPUT, isNonVisual, isNumericControl,
  numericControlValue, partParentIndex, partTextOf, resolveControl, uxmlBoolean,
} from '../controls/registry';
import { DEFAULT_THEME } from '../controls/theme';
import { decodedAttribute, rawAttribute } from '../model/attributes';
import type { ElementNode, NodeId, Warning } from '../model/types';
import { runtimeFace, textHeight, EDITOR_DEFAULT_FACE_INFO } from '../render/measure';
import { resolveFontPx } from '../render/values';
import type { ComputedStyle } from '../style/resolve';
import { fillProgressBars, placeSliderDraggers, reserveScrollbars } from './control-passes';
import type { ControlPassContext } from './control-passes';
import { createStyleReader, read } from './style-reader';
import { applyStyle } from './style-to-yoga';
import { noticeTextDifferences } from './text-notices';
import type { LayoutBox, LayoutOptions, LayoutPart, LayoutTree, TextContext } from './types';
import { wrapMarginFix } from './wrap-margin';

export type {
  LayoutBox, LayoutOptions, LayoutPart, LayoutTree, MeasureText, TextContext, TextMetrics,
} from './types';

let engine: Yoga | null = null;

/**
 * Purpose:      load the Yoga WebAssembly module.
 * Deps/Effects: caches the module; awaiting it more than once is harmless.
 *
 * Imported from `yoga-layout/load` rather than `yoga-layout`, whose default
 * entry uses top-level await. Going through `load` keeps this library's module
 * graph synchronous, which is what lets `render` stay a synchronous call.
 */
export async function loadLayoutEngine(): Promise<void> {
  engine ??= await loadYoga();
}

export function isLayoutEngineReady(): boolean {
  return engine !== null;
}

/** Yoga nodes created and not yet freed, across every tree. Tests read this. */
let liveNodes = 0;
export function liveNodeCount(): number {
  return liveNodes;
}

/**
 * Attributes that put words on screen in Unity but not in a fallback box.
 *
 * `text` is not the only one. Everything deriving from `BaseField` — TextField,
 * Toggle, Slider, DropdownField — names its caption `label`, and Foldout uses
 * `text`. A warning that looked at `text` alone would let a Toggle's caption
 * vanish without a word, which is the silent loss rule 6 exists to prevent.
 */
const CAPTION_ATTRIBUTES = ['text', 'label'] as const;

function captionsOf(node: ElementNode): string[] {
  return CAPTION_ATTRIBUTES.filter((name) =>
    node.attributes.some((a) => a.name === name && a.value.length > 0),
  );
}

/**
 * Purpose:      build a Yoga tree, compute layout, hand back boxes in panel
 *               coordinates.
 * Deps/Effects: owns created Yoga nodes until returning the tree, which owns
 *               them until disposed; on any failure frees all roots and rethrows.
 *               Calls host measureText and appends measurement warnings.
 * Requires:     `loadLayoutEngine()` must have resolved.
 */
export function layoutDocument(
  root: ElementNode,
  styles: ReadonlyMap<NodeId, ComputedStyle>,
  /**
   * Style per control part, from the cascade.
   *
   * Taken rather than computed. This module used to build part styles itself
   * from the registry's fixed declarations, which meant author USS could never
   * reach them — `#unity-content-container { flex-direction: row }` had nowhere
   * to land, because the part did not exist until after the cascade had run.
   * Resolving parts alongside elements is what fixes that, and computing them
   * in two places would put the second cascade back.
   */
  partStyles: ReadonlyMap<NodeId, ReadonlyMap<string, ComputedStyle>>,
  options: LayoutOptions,
): LayoutTree {
  const theme = options.theme ?? DEFAULT_THEME;
  const yoga = engine;
  if (yoga === null) {
    throw new Error('loadLayoutEngine() must be awaited before rendering');
  }

  const warnings: Warning[] = [];
  const boxes = new Map<NodeId, LayoutBox>();
  const parts = new Map<NodeId, LayoutPart[]>();
  const painted: ElementNode[] = [];
  const yogaOf = new Map<ElementNode, YogaNode>();
  /** Yoga node per part, in the same order as `parts`, so `collect` can pair them. */
  const partNodes = new Map<NodeId, YogaNode[]>();
  const allocated: YogaNode[] = [];
  const measurementWarnings = new Map<NodeId, Set<string>>();
  const parentOf = new Map<ElementNode, ElementNode>();
  (function link(n: ElementNode): void {
    for (const c of n.children) { parentOf.set(c, n); link(c); }
  })(root);
  const fontPxMemo = new Map<ElementNode, number>();
  /**
   * Purpose:      the font size Unity 6.7 resolves for an element, in px.
   * Ensures:      a percentage is of the parent's resolved size, and an inherited
   *               size is the parent's resolved size (never the percentage again).
   *               12 where nothing declares one, as the measure context always used.
   * Measured 2026-12-12 (6000.7.0f1, m2/godot-font-size-percent.json): 50% under
   * 20 px is 10 px. 6000.0.40f1 and 6000.3.25f1 read it as 50 px (t2-percent.json).
   */
  function fontPx(node: ElementNode | undefined, style?: ComputedStyle): number {
    if (node === undefined) return 12;
    if (style === undefined) {
      const hit = fontPxMemo.get(node);
      if (hit !== undefined) return hit;
    }
    const own = style ?? styles.get(node.id) ?? new Map();
    // A part's own style inherits from its element; an element's from its parent.
    const declared = own.get('font-size');
    const px = resolveFontPx(declared, style !== undefined ? fontPx(node) : fontPx(parentOf.get(node)));
    if (style === undefined) fontPxMemo.set(node, px);
    return px;
  }
  let created = 0;
  let disposed = false;

  const reader = createStyleReader(warnings, options.locate);
  const { warn, length } = reader;

  /** The bindings notice is about the document, so it is raised once. */
  let bindingsReported = false;

  /** Deps/Effects: appends at most one measurement warning per property and element, including inherited values. */
  function warnMeasurement(node: ElementNode, style: ComputedStyle, property: string,
    reason: 'not-rendered' | 'invalid-value' | 'version-dependent', message: string): void {
    const seen = measurementWarnings.get(node.id) ?? new Set<string>();
    if (seen.has(property)) return;
    seen.add(property);
    measurementWarnings.set(node.id, seen);
    warnings.push({
      kind: 'unsupported-property', reason, node: node.id, message,
      subject: { kind: 'property', property, value: read(style, property) },
    });
  }

  function measure(yg: YogaNode, text: string, style: ComputedStyle, node: ElementNode, partName?: string): void {
    const generator = read(style, '-unity-text-generator');
    const textGenerator = generator === 'standard' ? 'standard' : 'advanced';
    if (style.has('-unity-text-generator') && generator !== 'standard' && generator !== 'advanced') {
      warnMeasurement(node, style, '-unity-text-generator', 'invalid-value',
        `-unity-text-generator: ${generator} is invalid; measured as ${textGenerator}`);
    }
    // Measured: tests/layout/unity/<version>/{probe-panel,probe-editor-070}/c-whitespace.json.
    const whitespaceText = text.length > 0 && text.trim() === '' &&
      ['Label', 'Button', 'GroupBox'].includes(node.name.local);
    if (whitespaceText && textGenerator === 'standard') {
      yg.setMeasureFunc(() => ({ width: 0, height: 0 }));
      return;
    }
    const fontSize = length(style, 'font-size', node);
    const pxOf = (): number => (partName === undefined ? fontPx(node) : fontPx(node, style));
    if (fontSize?.kind === 'percent') {
      // 6000.0/6000.3: t2-percent.json (px). 6000.7: m2/godot-font-size-percent.json (of the parent).
      warnMeasurement(node, style, 'font-size', 'version-dependent',
        `font-size: ${read(style, 'font-size')} — Unity 6.7 takes a percentage of the parent size (measured as ${pxOf()}px); 6000.0 and 6000.3 read it as ${fontSize.value}px`);
    } else if (fontSize?.kind === 'px' && fontSize.value <= 0) {
      warnMeasurement(node, style, 'font-size', 'invalid-value',
        `font-size: ${read(style, 'font-size')} is not positive; measured as written`);
    } else if (style.has('font-size') && fontSize?.kind !== 'px') {
      warnMeasurement(node, style, 'font-size', 'not-rendered',
        `font-size: ${read(style, 'font-size')} is not measured; 12px is used`);
    }
    const context: TextContext = {
      fontSize: fontSize !== null && (fontSize.kind === 'px' || fontSize.kind === 'percent') ? pxOf() : 12,
      fontStyle: read(style, '-unity-font-style') || 'normal',
      whiteSpace: read(style, 'white-space') || 'normal',
      textGenerator,
    };
    // r15-tf-spaces: preserve significant spaces; ordinary single-space text
    // retains its existing host-measurer context (normal and pre-wrap agree).
    if (partName === INNER_TEXT_INPUT && / {2}|^ | $/m.test(text)) {
      context.whiteSpace = context.whiteSpace === 'normal' ? 'pre-wrap' : 'pre';
    }
    const font = options.fonts?.get(style);
    if (theme === 'runtime' && font === undefined) context.faceInfo = runtimeFace(text);
    if (font !== undefined) {
      context.fontFamily = font.family;
      const face = font.faceInfo;
      if (face === undefined && textGenerator === 'standard') {
        warnMeasurement(node, style, '-unity-font-definition', 'not-rendered',
          '-unity-font-definition: host font has no FaceInfo lineHeight; later Standard lines cannot be placed as Unity does');
      }
      if (face !== undefined) {
        if (Number.isFinite(face.pointSize) && face.pointSize > 0 &&
            Number.isFinite(face.ascentLine) && Number.isFinite(face.descentLine)) context.faceInfo = face;
        else warnMeasurement(node, style, '-unity-font-definition', 'invalid-value',
          '-unity-font-definition: invalid FaceInfo; measured without FaceInfo');
      }
    }
    for (const [property, field] of [
      ['letter-spacing', 'letterSpacing'], ['word-spacing', 'wordSpacing'],
      ['-unity-paragraph-spacing', 'paragraphSpacing'],
    ] as const) {
      const parsed = length(style, property, node);
      if (parsed?.kind === 'px') context[field] = parsed.value;
    }
    // probe-editor-070/*.json: Standard in 6000.0.40f1, Advanced in
    // 6000.3.25f1. The 0.6.0 text-spacing dumps show spacing beside spaces differs.
    let generatorOrigin = style.get('-unity-text-generator')?.origin;
    while (generatorOrigin?.kind === 'inherited') generatorOrigin = generatorOrigin.origin;
    const ownGenerator = generatorOrigin?.kind === 'rule' || generatorOrigin?.kind === 'inline';
    if (theme === 'editor' && !ownGenerator &&
        ((context.letterSpacing ?? 0) !== 0 || (context.wordSpacing ?? 0) !== 0)) {
      warnings.push({
        kind: 'version-dependent', reason: 'version-dependent', node: node.id,
        subject: { kind: 'property', property: '-unity-text-generator', value: '', affectsLayout: true },
        message: "Unity 6000.0.40f1's editor theme spaces this text with the standard text generator and 6000.3.25f1's with advanced; drawn as advanced",
      });
    }
    // Unity evidence: c07-TextField.json, both 6.3 themes: an empty input
    // retains a line box even though Unity's text measurement reports zero.
    if (text === '' && node.name.local === 'TextField') {
      yg.setMeasureFunc((_width, _widthMode, availableHeight, heightMode) => {
        const height = textHeight(1, context.fontSize, context.faceInfo ?? EDITOR_DEFAULT_FACE_INFO, 0, 0, context.textGenerator);
        return { width: 0, height: heightMode === MeasureMode.AtMost && Number.isFinite(availableHeight)
          ? Math.min(height, availableHeight) : height };
      });
      return;
    }
    yg.setMeasureFunc((availableWidth, widthMode, availableHeight, heightMode) => {
      const measured = options.measureText(
        text,
        context,
        read(style, 'position') !== 'absolute' && Number.isFinite(availableWidth) ? availableWidth : 0,
      );
      // Measured: g-clamp.json — AtMost clips text except absolute elements and TextField inner text.
      const clip = widthMode === MeasureMode.AtMost && Number.isFinite(availableWidth) &&
        read(style, 'position') !== 'absolute' && partName !== INNER_TEXT_INPUT;
      // Measured: g-clamp-h.json clips single-line inner text; c-edge.json (§32)
      // preserves multiline inner text height and leaves absolute text unconstrained.
      const clipHeight = heightMode === MeasureMode.AtMost && Number.isFinite(availableHeight) &&
        read(style, 'position') !== 'absolute' &&
        !(partName === INNER_TEXT_INPUT &&
          uxmlBoolean(rawAttribute(node, 'multiline')) === true);
      return {
        width: clip ? Math.min(measured.width, availableWidth) : measured.width,
        height: clipHeight ? Math.min(measured.height, availableHeight) : measured.height,
      };
    });
    if (whitespaceText && theme === 'editor') {
      warnings.push({
        kind: 'version-dependent', reason: 'version-dependent', node: node.id,
        subject: { kind: 'control', type: node.name.local },
        message: `<${node.name.local}> ${node.name.local === 'GroupBox' ? 'title' : 'text'} of only spaces is 0px high on Unity 6000.0.40f1 and 15px on 6000.3.25f1 (editor theme); drawn as 6000.3.25f1`,
      });
    }
  }

  function build(node: ElementNode, parent: YogaNode | null): void {
    if (isNumericControl(node) && numericControlValue(node).invalid) {
      const raw = rawAttribute(node, 'value');
      const problem = Number.isNaN(Number(raw)) ? 'a number' : 'a whole number';
      warnings.push({ kind: 'malformed', reason: 'invalid-value', node: node.id,
        subject: { kind: 'control', type: node.name.local },
        message: `<${node.name.local} value="${raw}"> is not ${problem}; the default ${numericControlValue(node).value} is used` });
    }
    if (isNonVisual(node)) {
      if (node.name.local === 'Bindings' && !bindingsReported) {
        bindingsReported = true;
        warnings.push({
          kind: 'unsupported-control',
          message: 'Data bindings are not evaluated in this preview; bound values show as written',
          node: node.id,
          reason: 'not-rendered',
          subject: { kind: 'control', type: 'Bindings' },
        });
      }
      return;
    }
    const style = styles.get(node.id) ?? new Map();
    const yg = yoga!.Node.create();
    allocated.push(yg);
    created++;
    liveNodes++;
    yogaOf.set(node, yg);
    painted.push(node);
    applyStyle(yg, style, node, reader);
    if (parent !== null) parent.insertChild(yg, parent.getChildCount());

    const { spec, fallback } = resolveControl(node);
    const text = decodedAttribute(node, 'text');
    const drawsText = spec.hasText && text !== undefined && text.length > 0;

    // probe-editor-070/c07-existing.json, col/button-empty: 4px vs 19px.
    if (theme === 'editor' && node.name.local === 'Button' && !drawsText) {
      warnings.push({
        kind: 'version-dependent', reason: 'version-dependent', node: node.id,
        subject: { kind: 'control', type: 'Button' },
        message: '<Button> with no text is 4px high on Unity 6000.0.40f1 and 19px on 6000.3.25f1 (editor theme); drawn as 6000.0.40f1',
      });
    }

    if (fallback) {
      // Drawn, not dropped — but say so. The one thing a preview must never do
      // is show a plausible screen that is missing part of the tree.
      const captions = captionsOf(node);
      warnings.push({
        kind: 'unsupported-control',
        message:
          `<${node.name.local}> has no renderer in this version and is drawn as a ` +
          `plain VisualElement` +
          (captions.length === 0
            ? ''
            : `; its ${captions.join(' and ')} attribute${captions.length > 1 ? 's are' : ' is'} not drawn`),
        node: node.id,
        reason: 'not-rendered',
        subject: { kind: 'control', type: node.name.local },
      });
    }

    if (drawsText) noticeTextDifferences(node, text, style, theme, warnings);

    if (drawsText && !childrenSizeText(node)) {
      // Yoga refuses to measure a node that has children, and would not ask for
      // an intrinsic size anyway. Text wins; dropping it silently would be worse.
      if (hasVisualChildren(node)) {
        warn(
          `<${node.name.local}> has both a text attribute and children; children are not drawn`,
          node,
          { reason: 'not-rendered', subject: { kind: 'control', type: node.name.local } },
        );
      }
      measure(yg, text, style, node);
      return;
    }

    // A Yoga measure function is legal only on a leaf. Children of an Image
    // stay in the normal layout tree. Never size a box from its background.
    const foreground = options.images?.get(node.id);
    const image = foreground?.asset;
    if (image && !hasVisualChildren(node)) {
      if (foreground.ratio) yg.setAspectRatio(foreground.ratio);
      const axis = (n: number | undefined, available: number, mode: MeasureMode) => {
        const natural = n && n > 0 && Number.isFinite(n) ? n : 0;
        return mode === MeasureMode.AtMost ? Math.min(available, natural) : natural;
      };
      yg.setMeasureFunc((w, wm, h, hm) => ({
        width: axis(image.width, w, wm), height: axis(image.height, h, hm),
      }));
    }

    // `<Style src="…">` names a stylesheet; it is not something on screen.
    // Laying it out would add a phantom box to the flow and report it as an
    // unsupported control, which names the wrong problem — the stylesheet is
    // handled in `parse`, and if it could not be loaded that is what warns.
    // File children default to the last non-text part (ScrollView's content
    // container); controls can instead keep them directly under the owner.
    let host = yg;
    if (spec.parts.length > 0) {
      // golden and golden-panel dumps agree across 6000.0.40f1 and 6000.3.25f1:
      // measured ScrollView parts do not introduce a version difference.
      const chain: LayoutPart[] = [];
      const nodes: YogaNode[] = [];
      const resolvedParts = partStyles.get(node.id);
      const builtIndices = new Map<number, number>();
      for (const [index, part] of spec.parts.entries()) {
        const partText = partTextOf(node, part);
        if (part.kind === 'leading-text' && !partText) continue;
        // Falls back to nothing rather than to the registry defaults: if the
        // cascade did not resolve this part, styling it from a second source
        // here is exactly the divergence this refactor removed.
        const style: ComputedStyle = resolvedParts?.get(part.name) ?? new Map();
        const partNode = yoga!.Node.create();
        allocated.push(partNode);
        created++;
        liveNodes++;
        applyStyle(partNode, style, node, reader);
        const parentIndex = partParentIndex(spec.parts, index);
        const parent = parentIndex === null ? null : builtIndices.get(parentIndex) ?? null;
        const partHost = parent === null ? yg : nodes[parent]!;
        partHost.insertChild(partNode, partHost.getChildCount());
        builtIndices.set(index, nodes.length);
        // c07-GroupBox: title is a sibling before file children, never a host.
        if (partText !== undefined) {
          measure(partNode, partText, style, node, part.name);
        } else if (spec.fileChildrenHost !== 'owner') host = partNode;
        nodes.push(partNode);
        // Box filled in by `collect`, once layout has actually run.
        chain.push({
          name: part.name,
          owner: node.id,
          parent,
          ...(partText !== undefined ? { text: partText } : {}),
          box: { left: 0, top: 0, width: 0, height: 0 },
          style,
        });
      }
      parts.set(node.id, chain);
      partNodes.set(node.id, nodes);
    }

    // Every child is built. A control this version does not know still gets a
    // node, so an unfamiliar tag costs its own appearance and nothing below it.
    for (const child of node.children) build(child, host);
  }

  try {
    // The `<ui:UXML>` element is the panel box itself. Styling it — `:root`
    // padding, say — therefore applies, which is what a preview should show.
    build(root, null);
    const rootNode = yogaOf.get(root)!;
    rootNode.setWidth(options.size.width);
    rootNode.setHeight(options.size.height);
    rootNode.setPositionType(PositionType.Relative);
    const recalculate = (): void => rootNode.calculateLayout(options.size.width, options.size.height, Direction.LTR);
    recalculate();

    const passes: ControlPassContext = { painted, parts, partNodes, theme, warnings, recalculate };
    reserveScrollbars(passes);
    fillProgressBars(passes);

    // Yoga reports each box relative to its parent; the painter wants panel
    // coordinates, so offsets accumulate through the file-child host: the owner
    // when declared, otherwise the last non-text part.
    function collect(node: ElementNode, offsetX: number, offsetY: number): void {
      const yg = yogaOf.get(node);
      if (yg === undefined) return;
      const box = yg.getComputedLayout();
      const fix = wrapMarginFix(yg);
      let left = offsetX + box.left + fix.dx;
      let top = offsetY + box.top + fix.dy;
      boxes.set(node.id, { left, top, width: box.width, height: box.height });

      const chain = parts.get(node.id);
      const nodes = partNodes.get(node.id);
      const { spec } = resolveControl(node);
      if (chain !== undefined && nodes !== undefined) {
        chain.forEach((part, index) => {
          const partBox = nodes[index]!.getComputedLayout();
          const partFix = wrapMarginFix(nodes[index]!);
          const parentBox = part.parent === null || part.parent === undefined ? boxes.get(node.id)! : chain[part.parent]!.box;
          part.box = { left: parentBox.left + partBox.left + partFix.dx, top: parentBox.top + partBox.top + partFix.dy,
            width: partBox.width, height: partBox.height };
          if (part.text === undefined && spec.fileChildrenHost !== 'owner') {
            left = part.box.left;
            top = part.box.top;
          }
        });
      }

      for (const child of node.children) collect(child, left, top);
    }
    collect(root, 0, 0);
    placeSliderDraggers(passes);
    return {
      boxes,
      parts,
      painted,
      warnings,
      dispose(): void {
        if (disposed) return;
        disposed = true;
        // Parts were inserted as children, so freeRecursive already covers them;
        // `created` counted them, so the live tally comes back to where it started.
        rootNode.freeRecursive();
        liveNodes -= created;
        yogaOf.clear();
        partNodes.clear();
      },
    };
  } catch (error) {
    // Collect roots before freeing: children become invalid handles afterwards.
    const roots = allocated.filter((node) => node.getParent() === null);
    for (const node of roots) node.freeRecursive();
    liveNodes -= created;
    throw error;
  }

}
