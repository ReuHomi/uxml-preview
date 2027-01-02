import { Align, Display, Edge, FlexDirection, PositionType, Unit, Wrap } from 'yoga-layout/load';
import type { Node as YogaNode } from 'yoga-layout/load';

/**
 * Yoga's relative position on the cross axis: top (or left), else minus bottom (or right).
 * Only a px top/left is measured (m2/y-wrap-inset.json). bottom/right and % follow Yoga's own
 * rule for relative positions, read from the source, not measured.
 */
function relativeInset(yg: YogaNode, parent: YogaNode, rowMain: boolean): number {
  const along = (edge: Edge): number | undefined => {
    const value = yg.getPosition(edge);
    if (value.unit === Unit.Point) return value.value;
    if (value.unit === Unit.Percent) {
      return (value.value / 100) * (rowMain ? parent.getComputedHeight() : parent.getComputedWidth());
    }
    return undefined;
  };
  const lead = along(rowMain ? Edge.Top : Edge.Left);
  if (lead !== undefined) return lead;
  const trail = along(rowMain ? Edge.Bottom : Edge.Right);
  return trail === undefined ? 0 : -trail;
}

/**
 * Purpose:      put back the cross-axis margins that yoga-layout 3.2.1 drops in the multi-line
 *               pass of a wrapping container (CalculateLayout.cpp, the per-line alignment
 *               switch). `FlexStart` adds the inset instead of the leading margin; `Center`
 *               centres the border box instead of the margin box. Unity applies the margins.
 *               USS: measured on 6000.7.0f1 — the M2 stage dumps (8 px) and
 *               m2/y-wrap-margin.json (row, column, align-self, percent, wrap-reverse, centre);
 *               tests/contract-090/y-wrap-margin.test.ts.
 * Deps/Effects: reads the computed layout of `yg` and its parent; call after the last
 *               calculateLayout. Line sizes are already right (Yoga counts the margins there), so
 *               only this box moves; its descendants are relative to it and move with it.
 * Ensures:      {dx: 0, dy: 0} for every other case. Not corrected because unmeasured:
 *               centre under wrap-reverse. Column wrap-reverse takes the row rule by symmetry
 *               (same Yoga code path); only row wrap-reverse is measured.
 */
export function wrapMarginFix(yg: YogaNode): { dx: number; dy: number } {
  const none = { dx: 0, dy: 0 };
  const parent = yg.getParent();
  if (parent === null) return none;
  const wrap = parent.getFlexWrap();
  if (wrap === Wrap.NoWrap) return none;
  if (yg.getPositionType() === PositionType.Absolute || yg.getDisplay() === Display.None) return none;
  const direction = parent.getFlexDirection();
  const rowMain = direction === FlexDirection.Row || direction === FlexDirection.RowReverse;
  // Yoga's resolveChildAlignment: auto takes the parent's align-items; baseline in a column is flex-start.
  let align = yg.getAlignSelf() === Align.Auto ? parent.getAlignItems() : yg.getAlignSelf();
  if (align === Align.Baseline && !rowMain) align = Align.FlexStart;
  const lead = yg.getComputedMargin(rowMain ? Edge.Top : Edge.Left);
  const trail = yg.getComputedMargin(rowMain ? Edge.Bottom : Edge.Right);
  let shift = 0;
  if (align === Align.FlexStart) {
    // wrap-reverse flips the line after the pass, so the missing leading margin is subtracted
    // (m2/y-wrap-margin.json, #reverse: rv-a 143, rv-b 126).
    shift = wrap === Wrap.Wrap ? lead : -lead;
  } else if (align === Align.Center && wrap === Wrap.Wrap) {
    // Margin box centred: lead + (line - h - lead - trail) / 2 = Yoga's (line - h) / 2 + this.
    shift = (lead - trail) / 2;
  }
  if (wrap === Wrap.Wrap && (align === Align.Stretch || align === Align.Center || align === Align.FlexEnd)) {
    // The same pass places these without the relative inset on the cross axis; Unity keeps it
    // (m2/y-wrap-inset.json: rs-a, rc-a, re-a, cs-a). Flex-start already carries the inset,
    // where it should carry the margin (above). wrap-reverse is not measured, so left as Yoga does.
    shift += relativeInset(yg, parent, rowMain);
  }
  return rowMain ? { dx: 0, dy: shift } : { dx: shift, dy: 0 };
}
