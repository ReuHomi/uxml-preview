/**
 * USS computed style to Yoga setters.
 *
 * Yoga's engine defaults are not USS's. `flex-direction` and `box-sizing`
 * happen to agree; `flex-shrink` does not (Yoga 0, USS 1). Rather than track
 * which is which, every supported property is written explicitly.
 *
 * Enum values are imported, never written as numbers. `PositionType.Absolute`
 * is 2 and `Align.Stretch` is 4, and a transposed digit here is a layout that
 * is wrong in a way no type checker can see.
 */

import {
  Align, BoxSizing, Display, Edge, FlexDirection, Gutter, Justify, Overflow, PositionType, Wrap,
} from 'yoga-layout/load';
import type { Node as YogaNode } from 'yoga-layout/load';

import type { ElementNode } from '../model/types';
import { parseNumber } from '../render/values';
import type { Length } from '../render/values';
import type { ComputedStyle } from '../style/resolve';
import { read } from './style-reader';
import type { StyleReader } from './style-reader';

const ALIGN: Readonly<Record<string, Align>> = {
  auto: Align.Auto,
  'flex-start': Align.FlexStart,
  center: Align.Center,
  'flex-end': Align.FlexEnd,
  stretch: Align.Stretch,
  baseline: Align.Baseline,
  'space-between': Align.SpaceBetween,
  'space-around': Align.SpaceAround,
  'space-evenly': Align.SpaceEvenly,
};

const JUSTIFY: Readonly<Record<string, Justify>> = {
  'flex-start': Justify.FlexStart,
  center: Justify.Center,
  'flex-end': Justify.FlexEnd,
  'space-between': Justify.SpaceBetween,
  'space-around': Justify.SpaceAround,
  'space-evenly': Justify.SpaceEvenly,
};

const DIRECTIONS: Readonly<Record<string, FlexDirection>> = {
  column: FlexDirection.Column,
  'column-reverse': FlexDirection.ColumnReverse,
  row: FlexDirection.Row,
  'row-reverse': FlexDirection.RowReverse,
};

const WRAPS: Readonly<Record<string, Wrap>> = {
  nowrap: Wrap.NoWrap,
  wrap: Wrap.Wrap,
  'wrap-reverse': Wrap.WrapReverse,
};

const SIDES: ReadonlyArray<readonly [string, Edge]> = [
  ['left', Edge.Left],
  ['top', Edge.Top],
  ['right', Edge.Right],
  ['bottom', Edge.Bottom],
];

/** Yoga's dimension setters take `auto`; the edge setters do not. */
function dimension(value: Length | null): number | 'auto' | `${number}%` | undefined {
  if (value === null) return undefined;
  switch (value.kind) {
    case 'px':
      return value.value;
    case 'percent':
      return `${value.value}%`;
    case 'auto':
      return 'auto';
    case 'none':
      return undefined;
  }
}

function edge(value: Length | null): number | `${number}%` | undefined {
  if (value === null) return undefined;
  if (value.kind === 'px') return value.value;
  if (value.kind === 'percent') return `${value.value}%`;
  return undefined;
}

/**
 * Purpose:      write one element's computed style onto its Yoga node.
 * Deps/Effects: mutates `yg`; reports unusable values through `reader`.
 */
export function applyStyle(yg: YogaNode, style: ComputedStyle, node: ElementNode, reader: StyleReader): void {
  const { warn, warnValue, length } = reader;

  // USS width always includes padding and border, with or without a
  // declaration saying so.
  yg.setBoxSizing(BoxSizing.BorderBox);

  yg.setFlexDirection(DIRECTIONS[read(style, 'flex-direction')] ?? FlexDirection.Column);
  yg.setFlexWrap(WRAPS[read(style, 'flex-wrap')] ?? Wrap.NoWrap);
  yg.setJustifyContent(JUSTIFY[read(style, 'justify-content')] ?? Justify.FlexStart);
  yg.setAlignItems(ALIGN[read(style, 'align-items')] ?? Align.Stretch);
  yg.setAlignSelf(ALIGN[read(style, 'align-self')] ?? Align.Auto);
  yg.setAlignContent(ALIGN[read(style, 'align-content')] ?? Align.FlexStart);

  yg.setFlexGrow(parseNumber(read(style, 'flex-grow')) ?? 0);
  yg.setFlexShrink(parseNumber(read(style, 'flex-shrink')) ?? 1);
  yg.setFlexBasis(dimension(length(style, 'flex-basis', node)));

  const position = read(style, 'position');
  if (position === 'fixed' || position === 'sticky') {
    warn(`position: ${position} treated as relative`, node, {
      reason: 'not-uss',
      subject: { kind: 'property', property: 'position', value: position },
    }, style.get('position'));
  }
  yg.setPositionType(
    position === 'absolute' ? PositionType.Absolute : PositionType.Relative,
  );

  const display = read(style, 'display');
  if (display === 'none') yg.setDisplay(Display.None);
  else if (display !== 'flex' && display !== 'initial') {
    // Grid is valid in 6.7. Keep Yoga's flex fallback until grid layout is available.
    const grid = display === 'grid';
    warn(`display: ${display} laid out as flex`, node, {
      reason: grid ? 'not-rendered' : 'invalid-value',
      subject: { kind: 'property', property: 'display', value: display,
        ...(grid && { since: '6000.7', affectsLayout: true }) },
    }, style.get('display'));
  }
  const overflow = read(style, 'overflow');
  if (overflow === 'hidden') yg.setOverflow(Overflow.Hidden);
  else if (overflow === 'auto' || overflow === 'scroll') {
    warn(`overflow: ${overflow} ignored; nothing scrolls`, node, {
      reason: 'not-uss',
      subject: { kind: 'property', property: 'overflow', value: overflow },
    }, style.get('overflow'));
  }

  yg.setWidth(dimension(length(style, 'width', node)));
  yg.setHeight(dimension(length(style, 'height', node)));
  // Measured 2026-10-15: tests/layout/unity/probes-0.6.0/aspect2.uxml;
  // dump: tests/layout/unity/6000.3.25f1/probe-editor/aspect2.json.
  // Unity passes a plain USS number directly to Yoga; auto leaves it unset.
  const aspectRatio = read(style, 'aspect-ratio').trim();
  if (aspectRatio !== 'auto' && aspectRatio !== 'initial') {
    const ratio = parseNumber(aspectRatio);
    if (ratio !== null && Number.isFinite(ratio)) yg.setAspectRatio(ratio);
    else warnValue(style, 'aspect-ratio', node, `cannot read "${aspectRatio}" as a number`, 'invalid-value', true);
  }
  yg.setMinWidth(edge(length(style, 'min-width', node)));
  yg.setMinHeight(edge(length(style, 'min-height', node)));
  yg.setMaxWidth(edge(length(style, 'max-width', node)));
  yg.setMaxHeight(edge(length(style, 'max-height', node)));

  // USS (Unity 6.7 manual, "USS supported properties"): row-gap is the space
  // between lines of a row and between items of a column; column-gap the
  // reverse. Yoga's Gutter means the same, so the values pass through.
  // Read from the manual, not measured: tests/layout/unity/probes-0.9.0/gap.uxml.
  yg.setGap(Gutter.Row, edge(length(style, 'row-gap', node)) ?? 0);
  yg.setGap(Gutter.Column, edge(length(style, 'column-gap', node)) ?? 0);

  for (const [side, e] of SIDES) {
    yg.setMargin(e, edge(length(style, `margin-${side}`, node)));
    yg.setPadding(e, edge(length(style, `padding-${side}`, node)));
    const border = edge(length(style, `border-${side}-width`, node));
    yg.setBorder(e, typeof border === 'number' ? border : undefined);
    yg.setPosition(e, edge(length(style, side, node)));
  }
}
