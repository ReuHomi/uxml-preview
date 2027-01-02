/**
 * One render, start to finish: templates, namespaces, cascade, fonts, images,
 * layout, paint. Each step is its own module; this file owns only their order
 * and the lifetime of what they allocate.
 */

import { resolveNamespaces } from '../controls/namespace';
import { DEFAULT_THEME, type Theme } from '../controls/theme';
import { layoutDocument } from '../layout/yoga';
import type { LayoutBox, MeasureText } from '../layout/yoga';
import type { NodeId, UxmlDocument, Warning } from '../model/types';
import { declarationLocator, resolveStyles } from '../style/resolve';
import type { ComputedStyle, ResolveResult } from '../style/resolve';
import { expandTemplates } from '../template/expand';
import type { ResolveAsset } from './css-map';
import { resolveFonts } from './fonts';
import type { ResolveFont } from './fonts';
import { resolveImages } from './images';
import { createDefaultMeasureText } from './measure';
import { paint } from './paint';

export interface RenderOptions {
  /**
   * Defaults to 'runtime' since 0.7.0 (Unity's PanelSettings runtime theme).
   * 'editor' is Unity's dark editor theme, used for the published 662/676 figure.
   * The core draws no panel background (transparent, as Unity does). Runtime
   * text is dark (#1b1b1b), so hosts drawing on a dark backdrop must provide
   * a panel background.
   */
  theme?: Theme;
  /** Resolves font assets once per distinct path and form in each render. */
  resolveFont?: ResolveFont;
  /**
   * Resolves Unity asset references to something a browser can load.
   *
   * USS background images look like `url("project://database/Assets/foo.png")`
   * or `resource("foo")`. Browsers cannot load these, so the host application
   * must map them to real URLs. Return `null` to draw a placeholder instead.
   * An Image source is resolved before layout. Return an ImageAsset with
   * natural dimensions for auto size, or a prepareSvg result from the
   * optional svg entry. A string remains a trusted, host-supplied URL.
   *
   * `form` says which of the two `path` came from — `'url'` is a path
   * (project-relative or absolute), `'resource'` is a Unity Resources-folder
   * name (no extension, resolved by Unity's own lookup rules). They are not
   * interchangeable: a host that ignores `form` and resolves both as file
   * paths will resolve `resource("foo")` against whatever happens to sit at
   * that path — the wrong image, silently, if one exists there at all.
   */
  resolveAsset?: ResolveAsset;

  /** Panel size in pixels. Defaults to the container's client size. */
  size?: { width: number; height: number };

  /**
   * Measures a control's text.
   *
   * The default uses a canvas, whose metrics move with the platform and the
   * installed fonts. Anything that needs a reproducible result — golden tests
   * above all — should supply its own.
   */
  measureText?: MeasureText;

  /** Pseudo-classes to render as active on every element, e.g. `new Set(['hover'])`. */
  activeStates?: ReadonlySet<string>;

  /**
   * Pseudo-classes to render as active per element, keyed by USS selector.
   *
   * ```ts
   * render(doc, el, { states: { '#UseButton': ['hover'], '#DropButton': ['disabled'] } });
   * ```
   *
   * States are explicit input rather than real mouse events, so the same call
   * always draws the same picture — which is what makes a rendered screen
   * something you can compare against Unity, or against yesterday.
   *
   * Per element and not per document because real screens mix: one button
   * hovered while another is disabled is the normal case, not an edge one.
   */
  states?: Readonly<Record<string, readonly string[]>>;
}

export interface RenderResult {
  /** The theme actually drawn, after option validation. */
  theme: Theme;
  /** Expanded document used for rendering, separate from the source AST. */
  document?: UxmlDocument;
  /** Computed styles keyed by rendered element id. */
  styles?: ReadonlyMap<NodeId, ComputedStyle>;
  /** Computed control part styles keyed by owner id and part name. */
  partStyles?: ResolveResult['partStyles'];
  /**
   * Everything the renderer could not honour: unsupported controls, properties,
   * selectors and units, plus unresolved assets. Distinct from
   * `UxmlDocument.warnings`, which covers malformed input and unresolved
   * `<Style src="…">` / `@import` references rather than render-time support.
   */
  warnings: readonly Warning[];
  /** Painted element per model node. Lets a host map a click back to the tree. */
  elements: ReadonlyMap<NodeId, HTMLElement>;
  /**
   * What Yoga computed, in panel coordinates, before any of it became CSS.
   *
   * Exposed because a layout bug has two possible homes — the Yoga mapping or
   * the painting — and CLAUDE.md's rule is to read both rather than guess.
   * Golden tests compare these numbers rather than pixels.
   */
  boxes: ReadonlyMap<NodeId, LayoutBox>;
  /**
   * Deps/Effects: frees the Yoga node tree (`freeRecursive`) and removes the
   * generated DOM from the container.
   *
   * Requires: must be called before re-rendering into the same container. Yoga
   * nodes are WASM handles and are not garbage collected.
   */
  dispose(): void;
}

/**
 * Purpose:      one warning per written declaration, not one per element it
 *               reached.
 * Ensures:      only warnings that carry a location are merged, and the first
 *               (in document order) is kept. A warning without `at` has
 *               nothing to tell two occurrences apart by, so it is left alone.
 */
function oncePerDeclaration(warnings: readonly Warning[]): Warning[] {
  // nodes is filled by declarationLocator for value-level warnings, resolveStyles for per-declaration judgements.
  const seen = new Map<string, Warning>();
  const out: Warning[] = [];
  for (const warning of warnings) {
    const w = { ...warning };
    const key = w.at === undefined ? undefined : JSON.stringify([w.kind, w.message, w.sourceDocument ?? null, w.at]);
    const first = key === undefined ? undefined : seen.get(key);
    if (first !== undefined) continue;
    if (key !== undefined) seen.set(key, w);
    out.push(w);
  }
  return out;
}

/**
 * Purpose:      draw a document into a container element.
 * Deps/Effects: replaces the container's children and allocates Yoga nodes.
 *               Call `dispose()` on the result before rendering again.
 * Requires:     `await loadLayoutEngine()` once, first. Yoga is WebAssembly and
 *               cannot be loaded synchronously; keeping that await out here is
 *               what lets this function stay synchronous, which the playground
 *               and the golden tests both want.
 */
export function render(
  doc: UxmlDocument,
  container: HTMLElement,
  options?: RenderOptions,
): RenderResult {
  const requestedTheme = options?.theme;
  const theme: Theme = requestedTheme === 'runtime' || requestedTheme === 'editor'
    ? requestedTheme
    : DEFAULT_THEME;
  const optionWarnings: Warning[] = requestedTheme === undefined || requestedTheme === theme
    ? []
    : [{
        kind: 'malformed',
        reason: 'invalid-value',
        message: `Unknown theme '${String(requestedTheme)}' in the theme option; drew the default theme '${theme}'. Accepted: 'runtime', 'editor'.`,
      }];
  const ownerDocument = container.ownerDocument;
  const size = options?.size ?? {
    width: container.clientWidth,
    height: container.clientHeight,
  };

  const expanded = expandTemplates(doc);
  const namespaceWarnings: Warning[] = [];
  const renderDocument = resolveNamespaces(expanded.document, namespaceWarnings);
  const resolved = resolveStyles(renderDocument, {
    theme,
    ...(options?.activeStates === undefined ? {} : { activeStates: options.activeStates }),
    ...(options?.states === undefined ? {} : { states: options.states }),
  });
  const measureText = options?.measureText ?? createDefaultMeasureText(ownerDocument);
  const locate = declarationLocator(renderDocument, resolved.matchedNodes);

  const fontResult = resolveFonts(
    resolved.styles, resolved.warnings, locate, options?.resolveFont, resolved.partStyles,
  );

  const images = resolveImages(renderDocument.root, resolved.styles, options?.resolveAsset, locate, ownerDocument);
  const tree = layoutDocument(renderDocument.root, resolved.styles, resolved.partStyles, {
    images: images.byNode,
    theme,
    size,
    measureText,
    fonts: fontResult.fonts,
    locate,
  });

  // Yoga nodes are already allocated at this point, and `dispose` does not
  // exist until the result object below is built. Anything thrown in between
  // would strand the whole tree — and the playground runs this path on every
  // keystroke, so it would strand one per character typed.
  let painted;
  try {
    painted = paint(renderDocument.root, tree.boxes, tree.parts, resolved.styles, container, {
      document: ownerDocument,
      checkedNodes: resolved.checkedNodes,
      theme,
      fonts: fontResult.fonts,
      resolveAsset: options?.resolveAsset,
      images: images.byNode,
      locate,
    });
  } catch (error) {
    tree.dispose();
    throw error;
  }

  let disposed = false;
  return {
    theme,
    warnings: oncePerDeclaration([
      ...optionWarnings,
      ...expanded.warnings,
      ...namespaceWarnings,
      ...fontResult.warnings.filter(w => !painted.appliedTint(w)),
      ...images.warnings,
      ...tree.warnings,
      ...painted.warnings,
    ]),
    elements: painted.elements,
    boxes: tree.boxes,
    document: renderDocument,
    styles: resolved.styles,
    partStyles: resolved.partStyles,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      tree.dispose();
      container.replaceChildren();
    },
  };
}
