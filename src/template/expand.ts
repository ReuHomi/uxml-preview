/**
 * UXML template declarations and render-time expansion.
 *
 * The parsed document remains the serialization source of truth.  This module
 * builds a second, render-only tree: `<ui:Instance>` becomes a derived
 * TemplateContainer and the template document's visual children are cloned
 * underneath it.  The loader is deliberately synchronous, matching
 * ParseOptions.resolveImport; hosts prefetch the dependency closure when they
 * need to avoid a cache miss during render.
 */

import { isNonVisual } from '../controls/registry';
import { decodeEntities } from '../parser/entities';
import { readImportResult } from '../parser/resolved-import';
import type { ImportResult } from '../parser/resolved-import';
import { parseUxml } from '../parser/uxml';
import { decodedAttribute, rawAttribute } from '../model/attributes';
import { sheetLocation } from '../style/resolve';
import type {
  Attribute,
  ElementNode,
  ElementName,
  NodeId,
  SheetItem,
  StyleSheet,
  UxmlDocument,
  Warning,
} from '../model/types';

export type TemplateResolver = (url: string, from: string | null) => ImportResult;
type TemplateDocumentParser = (source: string, resolver: TemplateResolver | undefined) => UxmlDocument;

let parseTemplateDocument: TemplateDocumentParser | undefined;

/** Internal registration avoids making the template loader depend on index.ts. */
export function registerTemplateParser(parser: TemplateDocumentParser): void {
  parseTemplateDocument = parser;
}

const resolvers = new WeakMap<UxmlDocument, TemplateResolver | undefined>();

/** Called by parse() so expansion can reuse the exact resolver the host passed. */
export function rememberTemplateResolver(
  document: UxmlDocument,
  resolver: TemplateResolver | undefined,
): void {
  resolvers.set(document, resolver);
}

/**
 * Purpose:      collect direct template dependencies without a regex pass.
 * Deps/Effects: parses `source`; no I/O and no model mutation.
 * Ensures:      returns decoded `<Template src>` values in source order.
 */
export function collectDependencies(source: string): string[] {
  const root = parseUxml(source).root;
  return root.children
    .filter((node) => node.name.local === 'Template')
    .flatMap((node) => {
      const src = rawAttribute(node, 'src');
      return src === undefined || src.length === 0 ? [] : [decodeEntities(src)];
    });
}

export interface TemplateExpansion {
  /** Render-only document. The caller must keep the original for serialization. */
  document: UxmlDocument;
  warnings: readonly Warning[];
}

/**
 * How deeply `<ui:Instance>` may nest before expansion stops with
 * `template-depth-exceeded`.
 *
 * Exported so a host that prefetches template files can walk exactly as deep
 * as the core will expand, instead of copying the number and drifting (the
 * VS Code extension's prefetch used 16 while the core went to 32). Not a
 * Unity limit — a bound on this renderer's work.
 */
export const TEMPLATE_DEPTH_LIMIT = 32;

/**
 * How many Instances of files with a host id one expansion clones.
 *
 * A template that contains itself is found by its id. A host that gives that file a new id each
 * time hides the cycle, and a template with two Instances of itself then grows as 2^depth before
 * the depth limit ends it. Not a Unity limit.
 */
const IDENTIFIED_INSTANCE_LIMIT = 10_000;

interface TemplateDeclaration {
  name: string;
  src: string;
  node: ElementNode;
}

interface LoadedTemplate {
  /** The id the host gave the file, else the URL that named it. */
  url: string;
  /** Whether `url` is an id from the host. */
  identified: boolean;
  from: string | null;
  document: UxmlDocument;
  declarations: Map<string, TemplateDeclaration>;
  /** Names declared with `path=` and no `src`: Unity 6.7 keeps the Instance but does not read the file. */
  pathOnly: Set<string>;
}

interface SourceMap {
  /** Source node id -> derived node id for this clone. */
  readonly nodes: Map<NodeId, NodeId>;
}

interface ExpansionContext {
  readonly resolver: TemplateResolver | undefined;
  readonly warnings: Warning[];
  readonly cache: Map<string, LoadedTemplate | null>;
  /** Loaded files by the id from the host, so that another spelling does not load one again. */
  readonly recordsById: Map<string, LoadedTemplate>;
  readonly sheetOffsets: WeakMap<UxmlDocument, readonly number[]>;
  readonly reportedWarnings: WeakSet<UxmlDocument>;
  readonly sheets: StyleSheet[];
  readonly styleRoots: Array<{ sheet: number; scope: NodeId }>;
  readonly sourceOffsets: WeakMap<UxmlDocument, number>;
  readonly sources: string[];
  sourceLength: number;
  /** Instances expanded from a file that the host gave an id; see IDENTIFIED_INSTANCE_LIMIT. */
  identifiedInstances: number;
  limitReported: boolean;
  readonly nextId: () => NodeId;
  /** Resolved declaration identities currently being expanded. */
  readonly stack: Array<{ key: string; label: string; id: string | null }>;
  /** TemplateContainers made from an Instance; the slot search does not enter them. */
  readonly instanceContainers: WeakSet<ElementNode>;
  /** A TemplateContainer's content container, when its template declares one. */
  readonly contentTargets: WeakMap<ElementNode, ElementNode>;
}

function templateDeclarations(document: UxmlDocument): Map<string, TemplateDeclaration> {
  const declarations = new Map<string, TemplateDeclaration>();
  for (const child of document.root.children) {
    if (child.name.local !== 'Template') continue;
    const name = decodedAttribute(child, 'name');
    const src = decodedAttribute(child, 'src');
    if (name === undefined || name.length === 0 || src === undefined || src.length === 0) continue;
    declarations.set(name, { name, src, node: child });
  }
  return declarations;
}

function pathOnlyDeclarations(document: UxmlDocument): Set<string> {
  const names = new Set<string>();
  for (const child of document.root.children) {
    if (child.name.local !== 'Template') continue;
    const name = decodedAttribute(child, 'name');
    const src = decodedAttribute(child, 'src');
    if (name === undefined || name.length === 0 || (src !== undefined && src.length > 0)) continue;
    if (decodedAttribute(child, 'path') !== undefined) names.add(name);
  }
  return names;
}

function cacheKey(url: string, from: string | null): string {
  return JSON.stringify([url, from]);
}

function packagePath(url: string): boolean {
  return /(?:^|\/)Packages\//i.test(url) || /PackageCache/i.test(url);
}

function addWarning(
  warnings: Warning[],
  kind: Warning['kind'],
  message: string,
  node?: ElementNode,
  sourceDocument?: string,
  detail: Pick<Warning, 'reason' | 'subject'> = {},
): void {
  warnings.push({
    kind,
    message,
    ...(node === undefined ? {} : { node: node.id }),
    ...(sourceDocument === undefined ? {} : { sourceDocument }),
    ...detail,
  });
}

function cloneAttribute(
  attributeValue: Attribute,
  offset = 0,
  sourceDocument: string | null | undefined = undefined,
): Attribute {
  return {
    ...attributeValue,
    span: {
      start: attributeValue.span.start + offset,
      end: attributeValue.span.end + offset,
    },
    ...(sourceDocument === undefined ? {} : { sourceDocument }),
  };
}

function cloneName(name: ElementName): ElementName {
  return { prefix: name.prefix, local: name.local };
}

/** Attribute values are stored as written (entities not decoded), so a made-up value is encoded. */
function escapeAttribute(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function emptySpan(): { start: number; end: number } {
  return { start: 0, end: 0 };
}

function shiftedSpan(span: { start: number; end: number }, offset: number): { start: number; end: number } {
  return { start: span.start + offset, end: span.end + offset };
}

function syntheticNode(
  id: NodeId,
  name: ElementName,
  attributes: Attribute[],
  children: ElementNode[],
  instance: NodeId | undefined,
): ElementNode {
  return {
    id,
    name,
    attributes,
    children,
    spans: { openTag: emptySpan(), inner: emptySpan(), closeTag: null },
    tagDirty: false,
    childrenDirty: false,
    ...(instance === undefined ? {} : { derived: { kind: 'template-container', instance } }),
  };
}

function cloneSheet(sheet: StyleSheet, offset: number, sourceDocumentFrom: string): StyleSheet {
  const items: SheetItem[] = sheet.items.map((item) => {
    if (item.kind !== 'import' || item.resolvedSheet === undefined) {
      return item.kind === 'rule'
        ? {
            ...item,
            rule: {
              ...item.rule,
              selectors: item.rule.selectors.map((selector) => ({
                ...selector,
                parts: selector.parts.map((part) => ({ ...part, simple: [...part.simple] })),
              })),
              declarations: item.rule.declarations.map((declaration) => ({ ...declaration })),
            },
          }
        : { ...item };
    }
    return { ...item, resolvedSheet: item.resolvedSheet + offset };
  });
  return { ...sheet, items, sourceDocumentFrom };
}

function ensureSheets(record: LoadedTemplate, context: ExpansionContext): readonly number[] {
  const existing = context.sheetOffsets.get(record.document);
  if (existing !== undefined) return existing;
  const offset = context.sheets.length;
  const offsets = record.document.sheets.map((_, index) => offset + index);
  // A `<Style>` sheet (from === null) was named by this UXML.
  const from = record.document.sheets.map((_, index) => sheetLocation(record.document, index).from ?? record.url);
  context.sheetOffsets.set(record.document, offsets);
  record.document.sheets.forEach((sheet, index) =>
    context.sheets.push(cloneSheet(sheet, offset, from[index]!)),
  );
  return offsets;
}

function ensureSource(document: UxmlDocument, context: ExpansionContext): number {
  const existing = context.sourceOffsets.get(document);
  if (existing !== undefined) return existing;
  const offset = context.sourceLength + 1;
  context.sourceOffsets.set(document, offset);
  context.sources.push(`\n${document.source}`);
  context.sourceLength += document.source.length + 1;
  return offset;
}

function addScopedRoots(
  record: LoadedTemplate,
  offsets: readonly number[],
  sourceMap: SourceMap,
  container: ElementNode,
  context: ExpansionContext,
): void {
  for (const root of record.document.styleRoots ?? []) {
    const sheet = offsets[root.sheet];
    if (sheet === undefined) continue;
    // A stylesheet attached at the template document root is attached to the
    // generated container. Nested `<Style>` elements retain their clone scope.
    const scope = sourceMap.nodes.get(root.scope) ?? container.id;
    context.styleRoots.push({ sheet, scope });
  }
}

interface InstanceTargets {
  readonly slots: Map<string, ElementNode>;
  content: ElementNode | null;
}

/**
 * Purpose:      find the slots and the content container of one cloned template.
 * Ensures:      the first `slot-name` per name and the first `content-container` win, in
 *               document order (6000.7.0f1, m2/g-template-slots.json: with two content
 *               containers the child goes into the first). The search does not enter a
 *               nested Instance's container, but that container itself can be the target.
 */
function instanceTargets(container: ElementNode, context: ExpansionContext): InstanceTargets {
  const targets: InstanceTargets = { slots: new Map(), content: null };
  const visit = (node: ElementNode): void => {
    for (const child of node.children) {
      const slot = decodedAttribute(child, 'slot-name');
      if (slot !== undefined && slot.length > 0 && !targets.slots.has(slot)) targets.slots.set(slot, child);
      if (targets.content === null && rawAttribute(child, 'content-container') !== undefined) targets.content = child;
      if (!context.instanceContainers.has(child)) visit(child);
    }
  };
  visit(container);
  return targets;
}

/** A child added to a TemplateContainer goes on to its content container (Unity's `contentContainer`). */
function contentOf(node: ElementNode, context: ExpansionContext): ElementNode {
  let target = node;
  for (let next = context.contentTargets.get(target); next !== undefined; next = context.contentTargets.get(target)) {
    target = next;
  }
  return target;
}

function collectNames(node: ElementNode, names: Map<string, number>): void {
  if (!isNonVisual(node)) {
    const name = decodedAttribute(node, 'name');
    if (name !== undefined && name.length > 0) names.set(name, (names.get(name) ?? 0) + 1);
  }
  for (const child of node.children) collectNames(child, names);
}

function allNamed(node: ElementNode, name: string, out: ElementNode[]): void {
  if (decodedAttribute(node, 'name') === name) out.push(node);
  for (const child of node.children) allNamed(child, name, out);
}

function applyOverrides(
  container: ElementNode,
  overrides: readonly ElementNode[],
  sourceOffset: number,
  sourceDocument: string | null,
  context: ExpansionContext,
): void {
  if (overrides.length === 0) return;
  const available = new Map<string, number>();
  collectNames(container, available);
  for (const override of overrides) {
    const requested = decodedAttribute(override, 'element-name');
    const ignoredStyle = decodedAttribute(override, 'style');
    if (ignoredStyle !== undefined) {
      addWarning(
        context.warnings,
        'override-style-ignored',
        `AttributeOverrides style for element-name "${requested ?? '(missing)'}" was ignored with value "${ignoredStyle}"`,
        override,
        sourceDocument ?? undefined,
        {
          reason: 'matches-unity',
          ...(requested === undefined ? {} : { subject: { kind: 'name', name: requested } }),
        },
      );
    }
    if (requested === undefined || requested.length === 0) continue;
    const targets: ElementNode[] = [];
    allNamed(container, requested, targets);
    if (targets.length === 0) {
      const names = [...available.keys()];
      addWarning(
        context.warnings,
        'override-target-missing',
        `AttributeOverrides target "${requested}" matched no element; available names: ${
          names.length === 0 ? '(none)' : names.join(', ')
        }`,
        override,
        sourceDocument ?? undefined,
        { reason: 'invalid-value', subject: { kind: 'name', name: requested } },
      );
      continue;
    }
    for (const target of targets) {
      for (const item of override.attributes) {
        if (item.name === 'element-name' || item.name === 'style') continue;
        const existing = target.attributes.find((candidate) => candidate.name === item.name);
        if (existing === undefined) {
          target.attributes.push(cloneAttribute(item, sourceOffset, sourceDocument));
        } else {
          existing.value = item.value;
          existing.sourceDocument = sourceDocument;
        }
      }
    }
  }
}

function hasTemplateSyntax(node: ElementNode): boolean {
  if (node.name.local === 'Template' || node.name.local === 'Instance') return true;
  return node.children.some(hasTemplateSyntax);
}

function makeContext(document: UxmlDocument, resolver: TemplateResolver | undefined): ExpansionContext {
  let next = 0;
  const visit = (node: ElementNode): void => {
    next = Math.max(next, Number(node.id) + 1);
    for (const child of node.children) visit(child);
  };
  visit(document.root);
  return {
    resolver,
    warnings: [],
    cache: new Map(),
    recordsById: new Map(),
    sheetOffsets: new WeakMap(),
    reportedWarnings: new WeakSet(),
    sourceOffsets: new WeakMap([[document, 0]]),
    sources: [document.source],
    sourceLength: document.source.length,
    identifiedInstances: 0,
    limitReported: false,
    sheets: [...document.sheets],
    styleRoots: [...(document.styleRoots ?? [])],
    nextId: () => next++ as NodeId,
    stack: [],
    instanceContainers: new WeakSet(),
    contentTargets: new WeakMap(),
  };
}

function loadTemplate(
  declaration: TemplateDeclaration,
  from: string | null,
  context: ExpansionContext,
): LoadedTemplate | null {
  const key = cacheKey(declaration.src, from);
  if (context.cache.has(key)) return context.cache.get(key) ?? null;

  const loaded = readImportResult(context.resolver?.(declaration.src, from), declaration.src);
  if (loaded === null) {
    context.cache.set(key, null);
    addWarning(
      context.warnings,
      'template-src-unresolved',
      `Template "${declaration.name}" src "${declaration.src}" could not be resolved from ${
        from === null ? 'the entry UXML' : `"${from}"`
      }; attempted resolveImport("${declaration.src}", ${from === null ? 'null' : `"${from}"`}); internal filesystem search paths: none`,
      declaration.node,
      from ?? undefined,
      { subject: { kind: 'import', url: declaration.src, from } },
    );
    if (packagePath(declaration.src)) {
      addWarning(
        context.warnings,
        'package-path-not-searched',
        `Template src "${declaration.src}" was unresolved; the resolver returned no source and the core does not independently search Unity Packages/Library/PackageCache paths`,
        declaration.node,
        from ?? undefined,
        { reason: 'not-rendered', subject: { kind: 'import', url: declaration.src, from } },
      );
    }
    return null;
  }

  const known = loaded.identified ? context.recordsById.get(loaded.id) : undefined;
  if (known !== undefined) {
    context.cache.set(key, known);
    return known;
  }

  // Insert a sentinel before parsing nested declarations. The cache entry is
  // replaced after parse; recursive references are caught by `stack`, while a
  // resolver that returns the same text still only performs one I/O call.
  const parser = parseTemplateDocument;
  if (parser === undefined) {
    throw new Error('template parser is not registered; import parse from src/index before expansion');
  }
  // A <Style src> written in this UXML is relative to this UXML, while an
  // @import is relative to the stylesheet that contains it. parse() signals
  // the former with `from === null`, so supply the template's own name there only.
  const parsed = parser(
    loaded.text,
    context.resolver === undefined
      ? undefined
      : (url, nestedFrom) => context.resolver!(url, nestedFrom ?? loaded.id),
  );
  const record: LoadedTemplate = {
    url: loaded.id,
    identified: loaded.identified,
    from,
    document: parsed,
    declarations: templateDeclarations(parsed),
    pathOnly: pathOnlyDeclarations(parsed),
  };
  context.cache.set(key, record);
  if (loaded.identified) context.recordsById.set(loaded.id, record);
  return record;
}

function addLoadedWarnings(
  record: LoadedTemplate,
  offsets: readonly number[],
  context: ExpansionContext,
): void {
  if (context.reportedWarnings.has(record.document)) return;
  context.reportedWarnings.add(record.document);
  for (const warning of record.document.warnings) {
    if (warning.at?.in === 'uss') {
      context.warnings.push({
        ...warning,
        at: { ...warning.at, sheet: offsets[warning.at.sheet] ?? warning.at.sheet,
          url: record.document.sheets[warning.at.sheet]?.origin ?? null,
          from: context.sheets[offsets[warning.at.sheet] ?? warning.at.sheet]?.sourceDocumentFrom ?? null },
        sourceDocument: record.document.sheets[warning.at.sheet]?.origin ?? record.url,
      });
    } else {
      // parse() does not know the template's own name, so a `<Style src>` it could not load says null.
      const subject = warning.subject?.kind === 'import' && warning.subject.from === null
        ? { subject: { ...warning.subject, from: record.url } } : {};
      context.warnings.push({ ...warning, ...subject, sourceDocument: record.url });
    }
  }
}

function cloneSourceNode(
  source: ElementNode,
  context: ExpansionContext,
  sourceMap: SourceMap,
  containing: LoadedTemplate | null,
  preserveId: boolean,
  depth: number,
): ElementNode {
  const id = preserveId ? source.id : context.nextId();
  const sourceOffset = containing === null ? 0 : context.sourceOffsets.get(containing.document) ?? 0;
  const sourceDocument =
    sourceOffset === 0 || containing === null ? undefined : containing.url;
  const result: ElementNode = {
    id,
    name: cloneName(source.name),
    attributes: source.attributes.map((item) => cloneAttribute(item, sourceOffset, sourceDocument)),
    children: [],
    spans: {
      openTag: shiftedSpan(source.spans.openTag, sourceOffset),
      inner: shiftedSpan(source.spans.inner, sourceOffset),
      closeTag: source.spans.closeTag === null ? null : shiftedSpan(source.spans.closeTag, sourceOffset),
    },
    tagDirty: source.tagDirty,
    childrenDirty: source.childrenDirty,
    ...(sourceOffset === 0 || containing === null
      ? {}
      : {
          sourceDocument: containing.url,
          sourceDocumentFrom: containing.from,
          sourceNode: source.id,
        }),
  };
  sourceMap.nodes.set(source.id, result.id);
  for (const child of source.children) {
    if (child.name.local === 'Template' || child.name.local === 'Style') continue;
    if (child.name.local === 'Instance') {
      const expanded = expandInstance(child, context, containing, sourceMap, depth + 1);
      if (expanded !== null) result.children.push(expanded);
      continue;
    }
    if (child.name.local === 'AttributeOverrides') continue;
    if (decodedAttribute(child, 'slot') !== undefined) {
      // Slot children are handled by the owning Instance, not by ordinary
      // recursive cloning. Keeping this guard prevents accidental placement if
      // a malformed input puts one directly in a template document.
      continue;
    }
    result.children.push(cloneSourceNode(child, context, sourceMap, containing, preserveId, depth));
  }
  return result;
}

function cloneTemplateChildren(
  record: LoadedTemplate,
  container: ElementNode,
  context: ExpansionContext,
  depth: number,
): SourceMap {
  const offset = ensureSource(record.document, context);
  // The template root disappears during expansion. Its children still use
  // the namespace declarations from that file, including for Image sources.
  container.attributes = container.attributes.filter(a => a.name !== 'xmlns' && !a.name.startsWith('xmlns:'));
  for (const attr of record.document.root.attributes) {
    if (attr.name === 'xmlns' || attr.name.startsWith('xmlns:')) {
      container.attributes.unshift(cloneAttribute(attr, offset, record.url));
    }
  }
  const sourceMap: SourceMap = { nodes: new Map([[record.document.root.id, container.id]]) };
  for (const child of record.document.root.children) {
    if (child.name.local === 'Template' || child.name.local === 'Style') continue;
    if (child.name.local === 'Instance') {
      const expanded = expandInstance(child, context, record, sourceMap, depth + 1);
      if (expanded !== null) container.children.push(expanded);
      continue;
    }
    if (child.name.local === 'AttributeOverrides') continue;
    if (decodedAttribute(child, 'slot') !== undefined) continue;
    container.children.push(cloneSourceNode(child, context, sourceMap, record, false, depth));
  }
  return sourceMap;
}

function expandInstance(
  instance: ElementNode,
  context: ExpansionContext,
  containing: LoadedTemplate | null,
  sourceMap: SourceMap,
  depth: number,
): ElementNode | null {
  const container = syntheticNode(
    context.nextId(),
    { prefix: instance.name.prefix, local: 'TemplateContainer' },
    instance.attributes
      .filter((item) => item.name !== 'template')
      .map((item) =>
        cloneAttribute(
          item,
          containing === null ? 0 : context.sourceOffsets.get(containing.document) ?? 0,
          containing === null || containing.url.length === 0 ? null : containing.url,
        ),
      ),
    [],
    instance.id,
  );
  context.instanceContainers.add(container);
  if (containing !== null) {
    container.sourceDocument = containing.url.length > 0 ? containing.url : null;
    container.sourceDocumentFrom = containing.from;
  }
  sourceMap.nodes.set(instance.id, container.id);

  const templateName = decodedAttribute(instance, 'template');
  const sourceDocument =
    containing === null || containing.url.length === 0 ? undefined : containing.url;
  const declaration = containing?.declarations.get(templateName ?? '');
  if (declaration === undefined) {
    const pathOnly = templateName !== undefined && containing?.pathOnly.has(templateName) === true;
    addWarning(
      context.warnings,
      'template-not-declared',
      pathOnly
        ? `Instance template "${templateName}" is declared with path=, which Unity does not read; Unity shows "Unknown Template: '${templateName}'"`
        : `Instance${templateName === undefined ? '' : ` template "${templateName}"`} has no matching Template declaration`,
      instance,
      sourceDocument,
      {
        reason: 'invalid-value',
        ...(templateName === undefined ? {} : { subject: { kind: 'name', name: templateName } }),
      },
    );
    if (!pathOnly) {
      // USS: Unity drops an Instance of an undeclared template, with its children, at import
      // (6000.7.0f1, m2/g-template-undeclared.json: no TemplateContainer, no child).
      sourceMap.nodes.delete(instance.id);
      return null;
    }
    // USS: a `<Template path=...>` Instance keeps its TemplateContainer, which holds Unity's
    // "Unknown Template" Label (6000.7.0f1, m2/g-template-slots.json, i-path).
    container.children.push(
      syntheticNode(
        context.nextId(),
        { prefix: instance.name.prefix, local: 'Label' },
        [{ name: 'text', value: escapeAttribute(`Unknown Template: '${templateName}'`), span: emptySpan() }],
        [],
        undefined,
      ),
    );
    return container;
  }

  const from = containing === null || containing.url.length === 0 ? null : containing.url;
  const pathEntry = {
    key: JSON.stringify([declaration.name, declaration.src, from]),
    label: `${declaration.name}@${declaration.src}`,
    id: null as string | null,
  };
  const reportCycle = (cycleAt: number): void => {
    const path = [...context.stack.slice(cycleAt), pathEntry]
      .map((entry) => entry.label)
      .join(' -> ');
    addWarning(
      context.warnings,
      'template-cycle',
      `Template cycle detected: ${path}`,
      instance,
      sourceDocument,
      { reason: 'invalid-value' },
    );
  };
  const cycleAt = context.stack.findIndex((entry) => entry.key === pathEntry.key);
  if (cycleAt >= 0) {
    reportCycle(cycleAt);
    return container;
  }
  if (depth >= TEMPLATE_DEPTH_LIMIT) {
    addWarning(
      context.warnings,
      'template-depth-exceeded',
      `Template expansion exceeded the depth limit ${TEMPLATE_DEPTH_LIMIT}: ${[
        ...context.stack,
        pathEntry,
      ].map((entry) => entry.label).join(' -> ')}`,
      instance,
      sourceDocument,
      { reason: 'not-rendered' },
    );
    return container;
  }

  const record = loadTemplate(declaration, from, context);
  if (record === null) {
    return container;
  }

  if (record.identified) {
    // The key above is the spelling; the id is the file.
    pathEntry.id = record.url;
    const sameFile = context.stack.findIndex((entry) => entry.id === record.url);
    if (sameFile >= 0) {
      reportCycle(sameFile);
      return container;
    }
  }
  if (record.identified && ++context.identifiedInstances > IDENTIFIED_INSTANCE_LIMIT) {
    if (!context.limitReported) {
      context.limitReported = true;
      addWarning(
        context.warnings,
        'template-depth-exceeded',
        `Template "${declaration.name}" and the Instances after it were not expanded: this document already ` +
          `has ${IDENTIFIED_INSTANCE_LIMIT} of them. Check that resolveImport returns the same id for the same file`,
        instance,
        sourceDocument,
        { reason: 'not-rendered' },
      );
    }
    return container;
  }

  ensureSource(record.document, context);
  context.stack.push(pathEntry);
  const templateMap = cloneTemplateChildren(record, container, context, depth);
  context.stack.pop();
  const offsets = ensureSheets(record, context);
  addLoadedWarnings(record, offsets, context);
  addScopedRoots(record, offsets, templateMap, container, context);

  const overrides = instance.children.filter((child) => child.name.local === 'AttributeOverrides');
  applyOverrides(
    container,
    overrides,
    containing === null ? 0 : context.sourceOffsets.get(containing.document) ?? 0,
    containing === null || containing.url.length === 0 ? null : containing.url,
    context,
  );

  // Instance children go into the slot they name, else into the content container, else
  // into the TemplateContainer, in document order (6000.7.0f1, m2/g-template-slots.json).
  // An unknown slot name is an error in Unity's console, and the child still goes to the
  // content container. A child that is itself an Instance is expanded like any other
  // (m2/g-slot-instance.json, b-direct).
  const targets = instanceTargets(container, context);
  const content = targets.content ?? container;
  if (targets.content !== null) context.contentTargets.set(container, targets.content);
  const scope = containing === null ? undefined : namespaceScopeAt(containing.document.root, instance);
  const placed: Array<{ source: ElementNode; node: ElementNode }> = [];
  for (const child of instance.children) {
    if (child.name.local === 'AttributeOverrides' || child.name.local === 'Style') continue;
    const node =
      child.name.local === 'Instance'
        ? expandInstance(child, context, containing, sourceMap, depth + 1)
        : cloneSourceNode(child, context, sourceMap, containing, false, depth);
    if (node === null) continue;
    // USS: a child keeps the namespace bindings of its own file (m2/g-slot-ns-*.json).
    if (scope !== undefined) node.namespaceScope = scope;
    placed.push({ source: child, node });
  }
  // USS: when the children hold another expanded Instance, Unity finds none of this
  // template's slots: every slot child goes to the content container and the error lists
  // no slots (6000.7.0f1, m2/g-slot-instance.json, i-direct and i-wrap). Measured only with
  // an inner template that has no slots; the probe does not show whose slots Unity reads.
  const slots = placed.some(({ node }) => holdsTemplate(node)) ? new Map<string, ElementNode>() : targets.slots;
  for (const { source, node } of placed) {
    const slot = decodedAttribute(source, 'slot');
    let target = content;
    if (slot !== undefined) {
      const found = slots.get(slot);
      if (found !== undefined) target = found;
      else {
        addWarning(
          context.warnings,
          'template-slot-unsupported',
          `Slot '${slot}' was not found. Existing slots: ${[...slots.keys()].join(', ')}`,
          source,
          sourceDocument,
          { reason: 'invalid-value' },
        );
      }
    }
    contentOf(target, context).children.push(node);
  }
  return container;
}

function holdsTemplate(node: ElementNode): boolean {
  return node.derived?.kind === 'template-container' || node.children.some(holdsTemplate);
}

/** Namespace bindings in force at `target` inside the source tree under `root`. */
function namespaceScopeAt(root: ElementNode, target: ElementNode): Record<string, string> | undefined {
  const declare = (node: ElementNode, into: Record<string, string>): Record<string, string> => {
    let out = into;
    for (const attr of node.attributes) {
      if (attr.name === 'xmlns' || attr.name.startsWith('xmlns:')) {
        if (out === into) out = { ...into };
        out[attr.name.slice(6)] = decodeEntities(attr.value);
      }
    }
    return out;
  };
  const walk = (node: ElementNode, scope: Record<string, string>): Record<string, string> | undefined => {
    const here = declare(node, scope);
    if (node === target) return here;
    for (const child of node.children) {
      const found = walk(child, here);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return walk(root, {});
}

/**
 * Expand all instances in a document into a derived tree.
 *
 * The entry UXML is represented as a tiny loaded record so the same recursive
 * path handles top-level and nested declarations. Its URL is null by contract.
 */
export function expandTemplates(document: UxmlDocument): TemplateExpansion {
  if (!hasTemplateSyntax(document.root)) return { document, warnings: [] };
  const context = makeContext(document, resolvers.get(document));
  const entryStyleRootCount = context.styleRoots.length;
  const entry: LoadedTemplate = {
    url: '',
    identified: false,
    from: null,
    document,
    declarations: templateDeclarations(document),
    pathOnly: pathOnlyDeclarations(document),
  };
  const sourceMap: SourceMap = { nodes: new Map([[document.root.id, document.root.id]]) };
  const root: ElementNode = {
    id: document.root.id,
    name: cloneName(document.root.name),
    attributes: document.root.attributes.map((item) => cloneAttribute(item)),
    children: [],
    spans: {
      openTag: { ...document.root.spans.openTag },
      inner: { ...document.root.spans.inner },
      closeTag: document.root.spans.closeTag === null ? null : { ...document.root.spans.closeTag },
    },
    tagDirty: document.root.tagDirty,
    childrenDirty: document.root.childrenDirty,
  };
  for (const child of document.root.children) {
    if (child.name.local === 'Template' || child.name.local === 'Style') continue;
    if (child.name.local === 'Instance') {
      const expanded = expandInstance(child, context, entry, sourceMap, 0);
      if (expanded !== null) root.children.push(expanded);
      continue;
    }
    if (child.name.local === 'AttributeOverrides') continue;
    if (decodedAttribute(child, 'slot') !== undefined) continue;
    root.children.push(cloneSourceNode(child, context, sourceMap, entry, true, 0));
  }
  for (let index = 0; index < entryStyleRootCount; index++) {
    const styleRoot = context.styleRoots[index]!;
    const scope = sourceMap.nodes.get(styleRoot.scope);
    if (scope !== undefined) context.styleRoots[index] = { ...styleRoot, scope };
  }

  const names = new Map<string, number>();
  collectNames(root, names);
  for (const [name, count] of names) {
    if (count > 1) {
      addWarning(
        context.warnings,
        'duplicate-name-in-tree',
        `name "${name}" occurs ${count} times after template expansion`,
        undefined,
        undefined,
        { reason: 'matches-unity', subject: { kind: 'name', name } },
      );
    }
  }

  return {
    document: {
      ...document,
      root,
      source: context.sources.join(''),
      sheets: context.sheets,
      styleRoots: context.styleRoots,
    },
    warnings: context.warnings,
  };
}
