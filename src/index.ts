/**
 * uxml-preview — public API surface.
 *
 * Only exports, and the one registration that ties the parser to template
 * expansion. Read AGENTS.md, "Before you add anything to the core", before you
 * add a line here.
 */

import { parse } from './parser/document';
import { registerTemplateParser } from './template/expand';

// The template expander parses the files it is given, and the parser hands the
// expander its import resolver. Registering the parser here keeps those two
// modules from importing each other.
registerTemplateParser((source, resolver) =>
  resolver === undefined ? parse(source) : parse(source, undefined, { resolveImport: resolver }),
);

// Document model
export type {
  Span,
  SourceRef,
  NodeId,
  ElementName,
  Attribute,
  ElementSpans,
  ElementNode,
  Combinator,
  SimpleSelector,
  SelectorPart,
  Selector,
  Declaration,
  Rule,
  SheetItem,
  StyleSheet,
  WarningKind,
  WarningKindMap,
  WarningReason,
  WarningSubject,
  Warning,
  UxmlDocument,
  StyleOrigin,
} from './model/types';

// Parsing, templates, serialization
export { parse };
export type { ParseOptions } from './parser/document';
export type { ImportResult, ResolvedImport } from './parser/resolved-import';
export { serialize } from './serializer/document';
export { collectDependencies, expandTemplates, TEMPLATE_DEPTH_LIMIT } from './template/expand';
export type { TemplateExpansion, TemplateResolver } from './template/expand';

// Styles
export { resolveStyles, explainProperty } from './style/resolve';
export type {
  Candidate,
  ComputedStyle,
  ComputedValue,
  ResolveOptions,
  ResolveResult,
} from './style/resolve';
export type { Specificity } from './style/specificity';
export { isInherited } from './style/properties';
export { USS_STATES } from './style/registry';
export type { UssState } from './style/registry';
export type { Theme } from './controls/theme';

// Rendering
export { loadLayoutEngine, isLayoutEngineReady, liveNodeCount } from './layout/yoga';
export type { LayoutBox, MeasureText, TextContext, TextMetrics } from './layout/yoga';
export { render } from './render/render';
export type { RenderOptions, RenderResult } from './render/render';
export type { ImageAsset, ResolveAsset } from './render/css-map';
export { createDefaultMeasureText, textHeight, EDITOR_DEFAULT_FACE_INFO } from './render/measure';
export type { FaceInfo } from './render/measure';
export { KNOWN_FONT_ASSET_FORMATS, readFontAsset } from './unity-project/font-asset';
export type {
  FontAssetFormat,
  FontAssetNotRead,
  FontAssetRead,
  FontAssetResult,
  KnownFontAssetFormat,
} from './unity-project/font-asset';
export { NODE_ATTRIBUTE, PART_ATTRIBUTE, PART_OWNER_ATTRIBUTE } from './render/paint';
export { classifyVisibility } from './render/visibility';
export type { Visibility } from './render/visibility';

// What this version covers
export { supportedControlNames } from './controls/registry';
export { KNOWN_DIVERGENCES } from './known-divergences';
export type { KnownDivergence } from './known-divergences';
