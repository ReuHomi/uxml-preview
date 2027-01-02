/** What goes into a layout and what comes out of it. No Yoga type appears here. */

import type { Theme } from '../controls/theme';
import type { ElementNode, NodeId, Warning } from '../model/types';
import type { ResolvedFont } from '../render/fonts';
import type { Foreground } from '../render/images';
import type { FaceInfo, TextGenerator } from '../render/measure';
import type { ComputedStyle, DeclarationLocator } from '../style/resolve';

export interface LayoutBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TextMetrics {
  width: number;
  height: number;
}

export interface TextContext {
  fontSize: number;
  /** `normal` | `bold` | `italic` | `bold-and-italic`. */
  fontStyle: string;
  whiteSpace: string;
  fontFamily?: string;
  faceInfo?: FaceInfo;
  letterSpacing?: number;
  wordSpacing?: number;
  paragraphSpacing?: number;
  textGenerator?: TextGenerator;
}

export type MeasureText = (
  text: string,
  context: TextContext,
  availableWidth: number,
) => TextMetrics;

export interface LayoutOptions {
  images?: ReadonlyMap<NodeId, Foreground>;
  /** Built-in theme; defaults to 'runtime'. */
  theme?: Theme;
  fonts?: ReadonlyMap<ComputedStyle, ResolvedFont>;
  size: { width: number; height: number };
  /**
   * Measures a control's text.
   *
   * Injectable because the default depends on a canvas, so results move with
   * the platform and the installed fonts — and Phase 5 cannot put a number on
   * accuracy if the measurement shifts underneath it.
   */
  measureText: MeasureText;
  /** Points a value-level warning at the declaration it came from. */
  locate?: DeclarationLocator;
}

/**
 * A laid-out element the file never mentioned, built by a control.
 *
 * Separate from `boxes` rather than sharing its keys: `NodeId` identifies
 * something in the document, and these have no document to be in. Giving them
 * borrowed ids would make "which node is this?" answerable with a lie, and an
 * editor asking that question needs to hear "this one is not yours".
 */
export interface LayoutPart {
  /** Unity's name, e.g. `unity-content-viewport`. */
  name: string;
  /** The element whose control built it. */
  owner: NodeId;
  /** Index in this owner’s laid-out parts, null for the owner itself. */
  parent?: number | null;
  /** Present for a measured text leaf; wrappers omit it. Text is entity-decoded. */
  text?: string;
  box: LayoutBox;
  /** Cascade output, including inheritance, theme and author rules. */
  style: ComputedStyle;
}

export interface LayoutTree {
  /** Computed box per element, in panel coordinates. */
  boxes: ReadonlyMap<NodeId, LayoutBox>;
  /**
   * Parts each element's control built, outermost first. The element's own
   * children were laid out inside the last wrapper; text parts are leading siblings.
   */
  parts: ReadonlyMap<NodeId, readonly LayoutPart[]>;
  /** Elements that were laid out, parents before children. */
  painted: readonly ElementNode[];
  warnings: readonly Warning[];
  /**
   * Deps/Effects: frees every Yoga node this tree owns.
   * Requires: `boxes` must not be read afterwards. Calling twice is harmless.
   */
  dispose(): void;
}
