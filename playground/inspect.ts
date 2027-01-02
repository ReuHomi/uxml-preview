/**
 * Pure tree indexing, element inspection, and warning grouping helpers for the
 * playground. Reuses core `explainProperty()` and `describeWarning()` so the
 * inspector never computes a second cascade or warning taxonomy.
 */
import { explainProperty } from '../src/index';
import type {
  Candidate,
  ElementNode,
  LayoutBox,
  NodeId,
  RenderResult,
  ResolveOptions,
  Span,
  StyleOrigin,
  UxmlDocument,
  Warning,
} from '../src/index';
import { describeWarning } from './warnings';
import type { WarningView } from './warnings';

export interface TreeItem {
  id: NodeId;
  type: string;
  name: string | null;
  classes: string[];
  label: string;
  depth: number;
  box: LayoutBox;
  sourceDocument: string | null;
  span: Span;
  derived: boolean;
}

export interface InspectedStyleRow {
  property: string;
  value: string;
  origin: StyleOrigin;
  originKind: StyleOrigin['kind'];
  originLabel: string;
  candidates: Candidate[];
}

export interface ElementInspection {
  id: NodeId;
  type: string;
  name: string | null;
  classes: string[];
  attributes: Array<{ name: string; value: string }>;
  box: LayoutBox;
  sourceDocument: string | null;
  span: Span;
  styles: InspectedStyleRow[];
}

export interface GroupedWarning {
  warning: Warning;
  view: WarningView;
  group: 'issues' | 'differences' | 'notes';
}

export interface WarningGroups {
  issues: GroupedWarning[];
  differences: GroupedWarning[];
  notes: GroupedWarning[];
}

function attrOf(node: ElementNode, name: string): string | undefined {
  return node.attributes.find((a) => a.name === name)?.value;
}

function formatOrigin(origin: StyleOrigin, doc: UxmlDocument): string {
  switch (origin.kind) {
    case 'inline':
      return origin.sourceDocument ? `inline (${origin.sourceDocument})` : 'inline';
    case 'rule': {
      const sheet = doc.sheets[origin.sheet];
      const where = origin.sourceDocument ?? sheet?.origin ?? 'USS';
      const item = sheet?.items[origin.item];
      const sel = item?.kind === 'rule' && sheet
        ? sheet.source.slice(item.rule.selectorSpan.start, item.rule.selectorSpan.end).trim()
        : '';
      const states = origin.states && origin.states.length > 0 ? ` [${origin.states.map((s) => ':' + s).join('')}]` : '';
      return sel ? `${sel}${states} · ${where}` : `rule${states} · ${where}`;
    }
    case 'inherited':
      return `inherited ← ${formatOrigin(origin.origin, doc)}`;
    case 'builtin-theme':
      return `Unity theme (${origin.unityVersion}) · ${origin.selector}`;
    case 'default':
      return 'USS default';
  }
}

export function indexRenderedTree(doc: UxmlDocument, result: RenderResult): TreeItem[] {
  const root = (result.document ?? doc).root;
  const items: TreeItem[] = [];
  const walk = (node: ElementNode, depth: number): void => {
    const box = result.boxes.get(node.id);
    const shown = box !== undefined && node !== root && node.name.local !== 'UXML';
    if (shown) {
      const name = attrOf(node, 'name') ?? null;
      const classes = (attrOf(node, 'class') ?? '').trim().split(/\s+/).filter(Boolean);
      const sourceDocument = typeof node.sourceDocument === 'string' && node.sourceDocument.length > 0
        ? node.sourceDocument
        : null;
      items.push({
        id: node.id,
        type: node.name.local,
        name,
        classes,
        label: name ? `${node.name.local}#${name}` : node.name.local,
        depth,
        box,
        sourceDocument,
        span: node.spans.openTag,
        derived: node.derived?.kind === 'template-container',
      });
    }
    for (const child of node.children) walk(child, shown ? depth + 1 : depth);
  };
  walk(root, 0);
  return items;
}

function findNodeById(root: ElementNode, id: NodeId): ElementNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNodeById(child, id);
    if (found !== null) return found;
  }
  return null;
}

export function inspectElement(
  doc: UxmlDocument,
  result: RenderResult,
  nodeId: NodeId,
  options?: ResolveOptions,
): ElementInspection | null {
  const renderedDoc = result.document ?? doc;
  const node = findNodeById(renderedDoc.root, nodeId);
  const box = result.boxes.get(nodeId);
  if (node === null || box === undefined) return null;

  const computed = result.styles?.get(nodeId);
  const styles: InspectedStyleRow[] = [];
  if (computed !== undefined) {
    for (const [property, entry] of [...computed.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const candidates = entry.origin.kind === 'inherited'
        ? []
        : explainProperty(renderedDoc, node, property, options);
      styles.push({
        property,
        value: entry.value,
        origin: entry.origin,
        originKind: entry.origin.kind,
        originLabel: formatOrigin(entry.origin, renderedDoc),
        candidates,
      });
    }
  }

  return {
    id: node.id,
    type: node.name.local,
    name: attrOf(node, 'name') ?? null,
    classes: (attrOf(node, 'class') ?? '').trim().split(/\s+/).filter(Boolean),
    attributes: node.attributes.map((a) => ({ name: a.name, value: a.value })),
    box,
    sourceDocument: typeof node.sourceDocument === 'string' && node.sourceDocument.length > 0
      ? node.sourceDocument
      : null,
    span: node.spans.openTag,
    styles,
  };
}

export function groupWarnings(warnings: readonly Warning[]): WarningGroups {
  const out: WarningGroups = { issues: [], differences: [], notes: [] };
  for (const warning of warnings) {
    const view = describeWarning(warning);
    let group: GroupedWarning['group'];
    if (warning.reason === 'matches-unity' || warning.kind === 'uss-differs-from-css') {
      group = 'notes';
    } else if (
      warning.reason === 'not-rendered' ||
      warning.reason === 'font-fallback' ||
      warning.reason === 'version-dependent'
    ) {
      group = 'differences';
    } else {
      group = 'issues';
    }
    out[group].push({ warning, view, group });
  }
  return out;
}
