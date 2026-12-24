/**
 * What some controls do to their own parts once a layout exists.
 *
 * A visible scrollbar, the fill of a ProgressBar and the dragger of a Slider
 * depend on sizes that only a finished layout has. Each pass reads one layout
 * and sets the part from it; the measurements are cited at each pass.
 */

import { Edge } from 'yoga-layout/load';
import type { Node as YogaNode } from 'yoga-layout/load';

import { isVertical, numericControlValue, uxmlBoolean } from '../controls/registry';
import { verticalScrollbarWidth } from '../controls/theme';
import type { Theme } from '../controls/theme';
import { rawAttribute } from '../model/attributes';
import type { ElementNode, NodeId, Warning } from '../model/types';
import type { LayoutPart } from './types';

export interface ControlPassContext {
  /** Laid-out elements, parents before children. */
  painted: readonly ElementNode[];
  parts: ReadonlyMap<NodeId, readonly LayoutPart[]>;
  /** Yoga node per part, in the same order as `parts`. */
  partNodes: ReadonlyMap<NodeId, readonly YogaNode[]>;
  theme: Theme;
  warnings: Warning[];
  /** Runs Yoga again over the whole tree. */
  recalculate: () => void;
}

/**
 * Purpose:      reserve the width a visible vertical scrollbar takes, then lay
 *               out again.
 * Deps/Effects: mutates part nodes and re-runs `calculateLayout`.
 *
 * Two passes are needed because the question is circular: whether a scrollbar
 * shows depends on the content height, and narrowing the viewport for one can
 * change that height. Unity resolves the same circle the same way. The loop is
 * bounded, and settling is the normal case — a second change would mean the
 * content grew taller *because* it got narrower, which only wrapping text does.
 *
 * This is not a correction applied to Yoga's answer. It is the input Unity
 * gives its own layout, and the width comes from `theme.ts` with the version
 * it was measured on, not from a number typed here.
 */
export function reserveScrollbars({ parts, partNodes, theme, recalculate }: ControlPassContext): void {
  const reserved = new Map<NodeId, number>();
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const [owner, chain] of parts) {
      const nodes = partNodes.get(owner);
      if (nodes === undefined) continue;
      const viewport = chain.findIndex((p) => p.name === 'unity-content-viewport');
      const content = chain.findIndex((p) => p.name === 'unity-content-container');
      if (viewport === -1 || content === -1) continue;

      const viewportBox = nodes[viewport]!.getComputedLayout();
      const contentBox = nodes[content]!.getComputedLayout();
      // A hair of tolerance: equal heights are not an overflow, and floating
      // point should not decide whether a scrollbar exists.
      const overflows = contentBox.height > viewportBox.height + 0.01;
      const want = verticalScrollbarWidth(overflows, theme);
      if ((reserved.get(owner) ?? 0) === want) continue;

      reserved.set(owner, want);
      nodes[viewport]!.setMargin(Edge.Right, want);
      changed = true;
    }
    if (!changed) break;
    recalculate();
  }
}

/**
 * Purpose:      size each ProgressBar's fill from its value, then lay out again.
 * Deps/Effects: mutates part nodes, appends to `warnings`, re-runs `calculateLayout`.
 * Measured: 6000.3.25f1/{probe-panel,probe-editor-070}/f-progress.json; AbstractProgressBar sets right after layout.
 */
export function fillProgressBars({ painted, parts, partNodes, theme, warnings, recalculate }: ControlPassContext): void {
  let found = false;
  for (const node of painted) {
    if (node.name.local !== 'ProgressBar') continue;
    found = true;
    const chain = parts.get(node.id)!;
    const nodes = partNodes.get(node.id)!;
    const background = nodes[chain.findIndex((p) => p.name === 'unity-progress-bar__background')]!;
    const progress = nodes[chain.findIndex((p) => p.name === 'unity-progress-bar__progress')]!;
    const { high, value } = numericControlValue(node);
    const width = Math.floor(background.getComputedLayout().width - 2);
    const rawFill = high === 0 ? 0 : width * value / high;
    const filled = Number.isFinite(rawFill) && rawFill > 0 ? rawFill : 0;
    progress.setPosition(Edge.Right, width - filled);
    if (theme === 'editor' && filled === 0) {
      warnings.push({
        kind: 'version-dependent', reason: 'version-dependent', node: node.id,
        subject: { kind: 'control', type: 'ProgressBar' },
        message: '<ProgressBar> at or below low-value is 1px wide on Unity 6000.0.40f1 and 0px on 6000.3.25f1 (editor theme); drawn as 6000.3.25f1',
      });
    }
  }
  if (found) recalculate();
}

/**
 * Purpose:      put each Slider's dragger where its value says.
 * Requires:     part boxes are final. Translation affects paint only, never layout boxes.
 * Unity evidence: 6000.3.25f1/{probe-panel,probe-editor-070}/d-slider*.json.
 */
export function placeSliderDraggers({ painted, parts }: Pick<ControlPassContext, 'painted' | 'parts'>): void {
  for (const node of painted) {
    const chain = parts.get(node.id);
    if (chain === undefined) continue;
    const container = chain.find((p) => p.name === 'unity-drag-container');
    const dragger = chain.find((p) => p.name === 'unity-dragger');
    if (container === undefined || dragger === undefined) continue;
    const { low, high, value: sliderValue } = numericControlValue(node);
    const ratio = high === low ? 0 : (sliderValue - low) / (high - low);
    let t = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
    if (uxmlBoolean(rawAttribute(node, 'inverted')) === true) t = 1 - t;
    const vertical = isVertical(rawAttribute(node, 'direction'));
    const value = vertical ? `0px ${(1 - t) * (container.box.height - dragger.box.height)}px`
      : `${t * (container.box.width - dragger.box.width)}px 0px`;
    for (const part of chain.filter((p) => p.name === 'unity-dragger' || p.name === 'unity-dragger-border')) {
      const style = new Map(part.style);
      style.set('translate', { value, origin: { kind: 'builtin-theme', selector: `#${part.name}`,
        property: 'translate', unityVersion: '6000.3.25f1' } });
      part.style = style;
    }
  }
}
