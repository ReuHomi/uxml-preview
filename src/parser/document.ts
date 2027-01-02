/**
 * From text to a document: the UXML tree, every stylesheet it names, and what
 * was malformed on the way.
 */

import { rawAttribute } from '../model/attributes';
import type { ElementNode, NodeId, StyleSheet, UxmlDocument, Warning } from '../model/types';
import { sheetLocation } from '../style/resolve';
import { rememberTemplateResolver } from '../template/expand';
import { decodeEntities } from './entities';
import { IDENTIFIED_IMPORT_LIMIT, readImportResult } from './resolved-import';
import type { ImportResult } from './resolved-import';
import { parseUss } from './uss';
import { parseUxml } from './uxml';

export interface ParseOptions {
  /**
   * Loads the text of a stylesheet the document refers to. Return `null` when
   * the path cannot be resolved; it is then reported as a warning and its rules
   * simply do not participate.
   *
   * Used for both ways a document can name a stylesheet — `@import` inside USS,
   * and `<Style src="…">` inside UXML. Both quote paths like
   * `project://database/Assets/UI/base.uss`, which only the host application
   * knows how to turn into file contents, and there is no reason for a host to
   * implement that lookup twice.
   *
   * Return the text, or `{ text, id }` when the same relative URL can mean two
   * files. `@import "Base.uss"` in `a/Common.uss` and in `b/Common.uss` is that
   * case: a URL alone does not say which `Base.uss` a third sheet belongs to,
   * and the id does. See `ResolvedImport`.
   *
   * `from` names the file containing this import: the `id` this hook returned
   * for that file, or, when it returned a plain string, exactly the string it
   * received as `url` then, unmodified. `null` for a `<Style src="…">` reference, which is
   * not contained in any stylesheet. A relative `@import` cannot be resolved
   * without this: `a.uss` importing `"b.uss"` means a path relative to `a.uss`,
   * not to the UXML document, and there is no other way for the host to learn
   * `a.uss`'s own location at the point it resolves `b.uss`.
   *
   * Non-breaking: this is an added argument, not a replacement one, so an
   * existing one-argument callback keeps working unchanged.
   *
   * Relative imports are deduplicated by `(url, from)`, so two parent sheets
   * may resolve the same spelling to different files. Root-fixed URLs —
   * `project://…` or a path beginning with `/` — are deduplicated by URL alone.
   */
  resolveImport?: (url: string, from: string | null) => ImportResult;
}

/**
 * Purpose:      the stylesheets a UXML document names via `<Style src="…">`.
 * Ensures:      document order is preserved, so a later sheet wins a tie.
 *
 * UI Builder writes one of these into the file whenever a stylesheet is
 * attached, which makes it the ordinary shape of a real document rather than an
 * optional extra. Ignoring it silently was the reason a real project's UXML
 * rendered unstyled with nothing said about why.
 */
function styleReferences(
  node: ElementNode,
  out: Array<{ url: string; scope: NodeId }> = [],
): Array<{ url: string; scope: NodeId }> {
  for (const child of node.children) {
    if (child.name.local === 'Style') {
      const src = rawAttribute(child, 'src');
      // Decoded here, not stored decoded: the model keeps the raw text so the
      // file round-trips, and the host needs the value the text stands for.
      if (src !== undefined && src.length > 0) {
        out.push({ url: decodeEntities(src), scope: node.id });
      }
    }
    styleReferences(child, out);
  }
  return out;
}

// Unity 6000.0.40f1: absolute-import-assets, absolute-import-project,
// absolute-import-package-project, and absolute-import-rooted-packages all
// load one global sheet across different parents.
function isRootedImport(url: string): boolean {
  return url.startsWith('project://') || url.startsWith('/');
}

/**
 * Parse UXML and USS text into a document model.
 *
 * Never throws on unsupported input: unknown controls, properties and selectors
 * are kept verbatim so they survive `serialize`. Only malformed text produces a
 * warning here — whether something can be *rendered* is decided downstream.
 */
export function parse(uxml: string, uss?: string, options?: ParseOptions): UxmlDocument {
  const tree = parseUxml(uxml);
  const warnings: Warning[] = [...tree.warnings];
  const sheets: StyleSheet[] = [];
  const styleRoots: Array<{ sheet: number; scope: NodeId }> = [];

  // The document's own `<Style src="…">` sheets come first, then anything the
  // caller passed directly — so a host that supplies both keeps the last word.
  const referenced: Array<{ text: string; origin: string; identified: boolean; scope: NodeId }> = [];
  for (const { url, scope } of styleReferences(tree.root)) {
    // Not contained in any stylesheet — this is the document naming its own
    // stylesheet directly, not an @import.
    const loaded = readImportResult(options?.resolveImport?.(url, null), url);
    if (loaded === null) {
      warnings.push({
        kind: 'import-unresolved',
        message:
          options?.resolveImport === undefined
            ? `<Style src="${url}"> was not loaded: pass resolveImport to read it, ` +
              'or pass the stylesheet text directly. Until then this document renders unstyled.'
            : `<Style src="${url}"> could not be resolved`,
        node: tree.root.id,
        subject: { kind: 'import', url, from: null },
      });
      continue;
    }
    referenced.push({ text: loaded.text, origin: loaded.id, identified: loaded.identified, scope });
  }

  if (uss !== undefined || referenced.length > 0) {
    // Imports are followed breadth-first. Repeating the same resolution request
    // is a cycle; the same relative spelling from a different parent is not.
    const seenImports = new Map<string, number | null>();
    // One file is one sheet when the host gives ids, in any spelling. Without an id, two URLs
    // are two sheets. The order this gives equals the order of one URL imported twice; what
    // Unity does with two imports of one file is unmeasured (docs/backlog.md).
    const importedIds = new Map<string, number>();
    // `root` is the `<Style>` sheet whose imports led here: a cycle back to it is not loaded again.
    interface SheetRoot { id: string | null; sheet: number }
    const queue: Array<{ text: string; origin: string | null; sheet: number; root: SheetRoot }> = [];
    let nextSheet = 0;
    let identifiedImports = 0;
    let limitReported = false;
    for (const reference of referenced) {
      const sheet = nextSheet++;
      queue.push({
        text: reference.text, origin: reference.origin, sheet,
        root: { id: reference.identified ? reference.origin : null, sheet },
      });
      styleRoots.push({ sheet, scope: reference.scope });
    }
    if (uss !== undefined) {
      const sheet = nextSheet++;
      queue.push({ text: uss, origin: null, sheet, root: { id: null, sheet } });
      styleRoots.push({ sheet, scope: tree.root.id });
    }

    while (queue.length > 0) {
      const next = queue.shift()!;
      const index = next.sheet;
      const parsed = parseUss(next.text, next.origin, index);
      sheets.push(parsed.sheet);
      warnings.push(...parsed.warnings);

      for (const item of parsed.sheet.items) {
        if (item.kind !== 'import') continue;
        const importKey = isRootedImport(item.url)
          ? item.url
          : JSON.stringify([item.url, next.origin]);
        if (seenImports.has(importKey)) {
          const seenSheet = seenImports.get(importKey);
          if (seenSheet !== null && seenSheet !== undefined) item.resolvedSheet = seenSheet;
          continue;
        }
        seenImports.set(importKey, null);
        if (identifiedImports >= IDENTIFIED_IMPORT_LIMIT) {
          if (!limitReported) {
            limitReported = true;
            warnings.push({
              kind: 'import-unresolved',
              message:
                `@import "${item.url}" and the imports after it were not loaded: this document already ` +
                `has ${IDENTIFIED_IMPORT_LIMIT} imported stylesheets. Check that resolveImport returns ` +
                'the same id for the same file',
              at: { in: 'uss', sheet: index, span: item.span },
              subject: { kind: 'import', url: item.url, from: next.origin },
            });
          }
          continue;
        }
        // `next.origin` is the id the host gave this sheet, else the exact
        // string it was itself resolved with as `url` (null for the top-level
        // `uss` argument) — never reconstructed, so it stays byte-identical
        // for the host.
        const loaded = readImportResult(options?.resolveImport?.(item.url, next.origin), item.url);
        if (loaded === null) {
          warnings.push({
            kind: 'import-unresolved',
            message:
              options?.resolveImport === undefined
                ? `@import "${item.url}" was not loaded: pass resolveImport to read it`
                : `@import "${item.url}" could not be resolved`,
            at: { in: 'uss', sheet: index, span: item.span },
            subject: { kind: 'import', url: item.url, from: next.origin },
          });
          continue;
        }
        const known = !loaded.identified ? undefined
          : loaded.id === next.root.id ? next.root.sheet : importedIds.get(loaded.id);
        const sheet = known ?? nextSheet++;
        seenImports.set(importKey, sheet);
        item.resolvedSheet = sheet;
        if (known !== undefined) continue;
        if (loaded.identified) {
          identifiedImports++;
          importedIds.set(loaded.id, sheet);
        }
        queue.push({ text: loaded.text, origin: loaded.id, sheet, root: next.root });
      }
    }
  }

  const document = { source: uxml, root: tree.root, sheets, styleRoots, warnings };
  for (const warning of warnings) {
    if (warning.at?.in === 'uss') Object.assign(warning.at, sheetLocation(document, warning.at.sheet));
  }
  rememberTemplateResolver(document, options?.resolveImport);
  return document;
}
