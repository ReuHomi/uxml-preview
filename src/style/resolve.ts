/**
 * The cascade: what style actually applies to each element.
 *
 * Output lives here, not on the model. Storing computed values back on nodes
 * would mean invalidating them whenever a rule changes, and a missed
 * invalidation shows the user a value that is no longer true. Recomputing is
 * cheap and cannot go stale.
 *
 * Precedence, highest first:
 *   1. the element's own `style` attribute
 *   2. matching rules, by specificity, ties going to the later rule
 *   3. inheritance from the parent, for the properties that inherit
 *   4. the USS default, which this module does not fill in
 *
 * Anything absent from the result is at its default. Not writing defaults keeps
 * the map small and keeps the default table in one place — the renderer, which
 * is what needs to know that `flex-direction` starts at `column`.
 */

import type {
  Declaration,
  ElementNode,
  NodeId,
  Rule,
  Selector,
  StyleOrigin,
  UxmlDocument,
  Warning,
} from '../model/types';
import { rawAttribute } from '../model/attributes';
import { implicitClassesOf, isCheckField, isCheckedInFile, isDisabledInFile, partParentIndex, partTextOf, resolveControl, supportedControlNames } from '../controls/registry';
import type { Theme } from '../controls/theme';
import { DEFAULT_THEME, RUNTIME_TEXT_VERSION, THEME_SHEETS, THEME_UNITY_VERSIONS } from '../controls/theme';
import { parseUss } from '../parser/uss';
import { attributeValueStart, parseDeclarationList } from '../parser/uss';
import { expandForCascade, expandShorthand, isInherited } from './properties';
import { emptyFallbackWarning, isUssState, propertyWarning, USS_STATES } from './registry';
import {
  buildParentMap,
  matchesSelector,
  statesRequiredBy,
  unityFragmentsIn,
  unsupportedFragment,
} from './selector';
import type { MatchContext } from './selector';
import { compareSpecificity, specificityOf } from './specificity';
import type { Specificity } from './specificity';

export interface ComputedValue {
  /** `var()` already substituted. Otherwise exactly as the author wrote it. */
  value: string;
  origin: StyleOrigin;
}

export type ComputedStyle = ReadonlyMap<string, ComputedValue>;

export interface ResolveOptions {
  /** Built-in theme; defaults to 'runtime'. */
  theme?: Theme;
  /**
   * Pseudo-classes to treat as active on every element, e.g. `new Set(['hover'])`.
   *
   * Blunt, and kept for the case where that is what you want. Per-element
   * control is `states`.
   */
  activeStates?: ReadonlySet<string>;
  /**
   * Pseudo-classes to activate per element, keyed by USS selector.
   *
   * ```ts
   * { '#UseButton': ['hover'], '#DropButton': ['disabled'] }
   * ```
   *
   * States are explicit input, never mouse events: a render that depends on
   * where the pointer is cannot be compared to anything twice.
   *
   * Keys are matched against the tree **without** any state applied, so a key
   * cannot switch itself on, and `:hover` in a key is meaningless.
   */
  states?: Readonly<Record<string, readonly string[]>>;
}

export interface ResolveResult {
  /** @internal Resolved Checked bits shared by styling and the substitute check glyph. */
  checkedNodes: ReadonlySet<NodeId>;
  /** @internal Element matches collected during this cascade, keyed by sheet and item. */
  matchedNodes: ReadonlyMap<string, readonly NodeId[]>;
  styles: ReadonlyMap<NodeId, ComputedStyle>;
  /**
   * Style per control part, keyed by the owning element and then Unity's name
   * for the part.
   *
   * Parts are resolved here rather than in the layout, because that is what
   * lets author USS reach them: `#unity-content-container { flex-direction: row }`
   * is how a real project lays out a scroll region's contents, and a part built
   * after the cascade had already run could never receive it.
   */
  partStyles: ReadonlyMap<NodeId, ReadonlyMap<string, ComputedStyle>>;
  warnings: readonly Warning[];
}

/**
 * What a selector is matched against: an element from the file, or a part a
 * control builds for itself.
 *
 * A part is not given a NodeId. `NodeId` means "this is in the document", and
 * a part is not — the same reason `StyleOrigin` has its own `builtin-theme`
 * variant rather than pointing at an invented file.
 */
type Target =
  | { readonly kind: 'element'; readonly node: ElementNode }
  | {
      readonly kind: 'part';
      readonly owner: ElementNode;
      readonly name: string;
      /** Index in the owner's parent-before-child part list. */
      readonly depth: number;
    };

/**
 * Where a declaration sits in the cascade's outermost comparison.
 *
 * Unity's control defaults are not "a stylesheet that loaded first" — they are
 * a lower origin, the way a browser's user-agent sheet is, so **an author rule
 * beats them regardless of specificity**. Measured, not reasoned: the
 * `states-disabled` case writes `Button { margin: 0 }` (a type selector, 0,0,1)
 * against the theme's `.unity-button` (a class, 0,1,0), and Unity puts the
 * button at x=0. Specificity alone would have put it at x=3.
 *
 * This is the axis the cascade was missing. Without it the theme wins ties it
 * should lose, and every value added to `theme.ts` spreads the error.
 */
export const enum Rank {
  BuiltinTheme = 0,
  Author = 1,
}

/** One declaration that competed, winner or not. */
export interface Candidate {
  property: string;
  value: string;
  origin: StyleOrigin;
  /** Compared before specificity. A built-in default never beats author USS. */
  rank: Rank;
  specificity: Specificity;
  /** Position in cascade order; higher wins a specificity tie within a rank. */
  order: number;
  winner: boolean;
  /** Set when `value` is a whole shorthand value to split after var() substitution (`expandForCascade`). */
  shorthand?: string;
}

/** Inline styles outrank every selector, so they are given an unreachable score. */
const INLINE_SPECIFICITY: Specificity = [Number.MAX_SAFE_INTEGER, 0, 0];

interface FlatRule {
  rule: Rule;
  sheet: number;
  item: number;
  /** UXML subtree this author sheet is attached to. Absent for built-in rules. */
  scope?: NodeId;
  /** From the built-in control defaults rather than from the user's files. */
  builtin?: boolean;
}

/**
 * Unity's control defaults, parsed once.
 *
 * Parsed rather than hand-built so it goes through the same selector and
 * specificity code as author USS. A theme rule that scored differently from an
 * identical rule in a user's file would be a second cascade, and the bug it
 * produced would be unreproducible from the stylesheet the user can see.
 */
const THEME_RULES: Readonly<Record<Theme, FlatRule[]>> = {
  editor: parseThemeRules('editor'),
  runtime: parseThemeRules('runtime'),
};

function parseThemeRules(theme: Theme): FlatRule[] {
  return parseUss(THEME_SHEETS[theme], null, -1).sheet.items.flatMap(
    (item, index) =>
      item.kind === 'rule' ? [{ rule: item.rule, sheet: -1, item: index, builtin: true }] : [],
  );
}

/** The selector text a theme rule was written with, for provenance. */
function themeSelectorText(rule: Rule, theme: Theme): string {
  return THEME_SHEETS[theme].slice(rule.selectorSpan.start, rule.selectorSpan.end).trim();
}

/**
 * Purpose:      which pseudo-classes are active on each element.
 * Deps/Effects: appends a warning for any `states` key that is not a usable
 *               selector; the key is then ignored rather than throwing.
 * Ensures:      keys are matched with no states active, so a key can never
 *               switch itself on and the result cannot depend on its own output.
 *
 * The keys go through the ordinary USS selector parser — wrapped in an empty
 * rule — so `#a`, `.b .c` and `Button.primary` mean exactly what they mean in a
 * stylesheet. A second, hand-written selector syntax here would be one more
 * thing that can disagree with the first.
 */
function buildStateMap(
  doc: UxmlDocument,
  base: MatchContext<Target>,
  options: ResolveOptions | undefined,
  warnings: Warning[],
): {
  states: Map<ElementNode, ReadonlySet<string>>;
  disabledSubtree: ReadonlySet<ElementNode>;
} {
  const global = options?.activeStates ?? new Set<string>();
  const entries = Object.entries(options?.states ?? {});

  const parsed: Array<{ selectors: readonly Selector[]; states: readonly string[] }> = [];
  for (const [key, states] of entries) {
    // This API's own input check; no Unity counterpart. Reject rule syntax in selector keys.
    const items = /[{};]/.test(key) ? [] : parseUss(`${key} {}`, null, -1).sheet.items;
    const rule = items.length === 1 && items[0]?.kind === 'rule' ? items[0] : undefined;
    const bad = rule === undefined ? key : unsupportedFragment(rule.rule.selectors);
    if (rule === undefined || bad !== null) {
      warnings.push({
        kind: 'unsupported-selector',
        message: `states key "${key}" is not a usable USS selector; it is ignored`,
        reason: 'not-uss',
        subject: { kind: 'states-key', key },
      });
      continue;
    }
    const selectors = rule.rule.selectors;
    const matches = (node: ElementNode): boolean =>
      selectors.some((selector) => matchesSelector<Target>(selector, { kind: 'element', node }, base)) ||
      node.children.some(matches);
    if (!matches(doc.root)) {
      const stateInKey = selectors.some((selector) => statesRequiredBy(selector).some(isUssState));
      warnings.push({
        kind: 'unsupported-selector', reason: 'invalid-value',
        message: `states key "${key}" matches no element` + (stateInKey
          ? ': keys are matched before any state is applied, so a state in the key never matches' : ''),
        subject: { kind: 'states-key', key, problem: stateInKey ? 'state-in-key' : 'matches-nothing' },
      });
    }
    for (const state of new Set(states)) {
      if (isUssState(state)) continue;
      warnings.push({
        kind: 'unsupported-selector', reason: 'invalid-value',
        message: `states key "${key}" lists unknown state "${state}"; Unity sets no such state`,
        subject: { kind: 'states-key', key, problem: 'unknown-state', state },
      });
    }
    parsed.push({ selectors, states: states.filter(isUssState) });
  }

  const map = new Map<ElementNode, ReadonlySet<string>>();
  const disabledSubtree = new Set<ElementNode>();

  const visit = (node: ElementNode, inheritedDisabled: boolean): void => {
    const disabled = inheritedDisabled || isDisabledInFile(node);
    const set = new Set<string>([...global].filter(isUssState));
    if (disabled) disabledSubtree.add(node);
    if (disabled) set.add('disabled');
    // Measured 2026-10-15: tests/layout/unity/probes-0.6.0 and
    // tests/layout/unity/<version>/probe-editor (6000.0.40f1, 6000.3.25f1).
    else set.add('enabled');
    for (const entry of parsed) {
      if (entry.selectors.some((s) => matchesSelector<Target>(s, { kind: 'element', node }, base))) {
        for (const state of entry.states) set.add(state);
      }
    }
    // USS: Disabled alone, never Enabled too (e-disabled / v-enabled Unity probes).
    if (set.has('disabled')) set.delete('enabled');
    if (isCheckField(node) && isCheckedInFile(node)) set.add('checked');
    map.set(node, set);
    for (const child of node.children) visit(child, disabled);
  };
  visit(doc.root, false);
  return { states: map, disabledSubtree };
}

interface Prepared {
  theme: Theme;
  ctx: MatchContext<Target>;
  usable: FlatRule[];
  warnings: Warning[];
  declarationWarnings: Map<Warning, string>;
}

/**
 * Rules in cascade order, with imported sheets spliced in where the `@import`
 * appears. An imported rule therefore loses a tie to a rule written after the
 * import, which is the order the author sees on the page.
 */
function cascadeOrder(doc: UxmlDocument, theme: Theme): FlatRule[] {
  const out: FlatRule[] = [];

  // Control defaults go first, so an author rule of equal specificity wins on
  // order. That is the whole reason Unity's own theme is overridable.
  out.push(...THEME_RULES[theme]);

  // A sheet that is named more than once in a scope counts where it is named last. Measured on
  // 6000.7.0f1 (v0100/dup-import.json) for a repeated @import, two importing sheets, and a <Style>
  // with an importing sheet. So the walk runs backwards and keeps the first meeting, which also
  // ends import cycles and visits each sheet once per scope.
  const author: FlatRule[] = [];
  const visited = new Map<NodeId, Set<number>>();
  const walk = (index: number, scope: NodeId): void => {
    const inScope = visited.get(scope) ?? new Set<number>();
    if (inScope.has(index)) return;
    inScope.add(index);
    visited.set(scope, inScope);
    const sheet = doc.sheets[index];
    if (sheet === undefined) return;
    for (let i = sheet.items.length - 1; i >= 0; i--) {
      const item = sheet.items[i]!;
      if (item.kind === 'rule') {
        author.push({ rule: item.rule, sheet: index, item: i, scope });
      } else if (item.kind === 'import') {
        // No sheet means that parse() could not load it and said so. A sheet with the same URL
        // elsewhere in the document can be another file, so it is not a substitute.
        if (item.resolvedSheet !== undefined) walk(item.resolvedSheet, scope);
      }
    }
  };
  const roots =
    doc.styleRoots ??
    (doc.sheets.length === 0 ? [] : [{ sheet: 0, scope: doc.root.id }]);
  // Template sheets are intentionally appended after parent roots. G3-6
  // matches Unity; equal-specificity parent-vs-template precedence is still
  // unmeasured (C7). Reordering can flip color or padding without a geometry regression.
  for (const root of [...roots].reverse()) walk(root.sheet, root.scope);
  // Not push(...author): a large sheet can exceed the argument limit.
  return out.concat(author.reverse());
}

function isWithinScope(target: Target, scope: NodeId, ctx: MatchContext<Target>): boolean {
  let current: Target | null = target;
  while (current !== null) {
    if (current.kind === 'element' && current.node.id === scope) return true;
    current = ctx.parentOf(current);
  }
  return false;
}

function hasRootPseudo(rule: Rule): boolean {
  return rule.selectors.some((s) =>
    s.parts.some((p) => p.simple.some((x) => x.kind === 'pseudo' && x.name === 'root')),
  );
}

/** The selector group as the author wrote it. */
function selectorText(doc: UxmlDocument, flat: FlatRule): string {
  const span = flat.rule.selectorSpan;
  return doc.sheets[flat.sheet]?.source.slice(span.start, span.end) ?? '';
}

/** Derives the resolver request without adding importer state to the model. */
export function sheetLocation(doc: UxmlDocument, index: number): { url: string | null; from: string | null } {
  const sheet = doc.sheets[index];
  // The first importer is the one that loaded the sheet; the others share it. A `<Style>` sheet
  // that an import cycle leads back to was not loaded by an import.
  const importer = doc.styleRoots?.some((root) => root.sheet === index) ? undefined : doc.sheets.find((candidate) => candidate.items.some((item) =>
    item.kind === 'import' && item.resolvedSheet === index));
  return { url: sheet?.origin ?? null, from: sheet?.sourceDocumentFrom ?? importer?.origin ?? null };
}

function warningSource(doc: UxmlDocument, sheet: number): Pick<Warning, 'sourceDocument'> {
  const sourceDocument = doc.sheets[sheet]?.origin;
  return typeof sourceDocument === 'string' ? { sourceDocument } : {};
}

/**
 * Purpose:      shared setup for both entry points below.
 * Ensures:      rules holding syntax USS does not have are excluded here, once,
 *               so neither caller can accidentally match against one.
 */
function prepare(doc: UxmlDocument, options?: ResolveOptions): Prepared {
  const theme = options?.theme ?? DEFAULT_THEME;
  const parents = buildParentMap(doc.root);
  const warnings: Warning[] = [];
  const declarationWarnings = new Map<Warning, string>();

  const NO_STATES: ReadonlySet<string> = new Set();

  const writtenClasses = (node: ElementNode): string[] => {
    const raw = rawAttribute(node, 'class');
    return raw === undefined ? [] : raw.split(/\s+/).filter((c) => c.length > 0);
  };

  // Every rule asks every element for its classes, so the list is built once per element. Nothing
  // edits the document while one resolution runs, and the cache ends with it.
  const elementClasses = new Map<ElementNode, readonly string[]>();
  const classesOfElement = (node: ElementNode): readonly string[] => {
    let classes = elementClasses.get(node);
    if (classes === undefined) {
      classes = [...writtenClasses(node), ...implicitClassesOf(node)];
      elementClasses.set(node, classes);
    }
    return classes;
  };

  const shared = {
    /**
     * The rule the measurement forced.
     *
     * An element from the file gets its *file* parent, even when its layout
     * parent is a part — `#Grid > .slot` reaches a slot inside a ScrollView in
     * Unity, so parts are transparent here. Parts themselves follow the real
     * physical hierarchy through partParentIndex, with roots inside their owner.
     * That is the hierarchy the dumps show, so descendant selectors like
     * `.panel #unity-content-viewport` behave as they do in Unity.
     */
    parentOf: (target: Target): Target | null => {
      if (target.kind === 'element') {
        const parent = parents.get(target.node) ?? null;
        return parent === null ? null : { kind: 'element', node: parent };
      }
      const chain = resolveControl(target.owner).spec.parts;
      const depth = partParentIndex(chain, target.depth);
      if (depth === null) return { kind: 'element', node: target.owner };
      return { kind: 'part', owner: target.owner, name: chain[depth]!.name, depth };
    },
    isRoot: (target: Target): boolean =>
      target.kind === 'element' && target.node === doc.root,
    // Wrapper type remains the existing inference (part-type-selector);
    // c07-GroupBox dumps measure the leading part as an unnamed Label.
    typeNameOf: (target: Target): string =>
      target.kind === 'element' ? target.node.name.local
        : resolveControl(target.owner).spec.parts[target.depth]?.typeName ??
          (resolveControl(target.owner).spec.parts[target.depth]?.kind === 'leading-text' ? 'Label' : 'VisualElement'),
    idOf: (target: Target): string | undefined =>
      target.kind === 'element' ? rawAttribute(target.node, 'name')
        : resolveControl(target.owner).spec.parts[target.depth]?.kind === 'leading-text' || resolveControl(target.owner).spec.parts[target.depth]?.unnamed ? undefined : target.name,
    // Implicit classes are as real as written ones for matching: in Unity the
    // element genuinely carries them, which is why `.unity-button` in author USS
    // hits a plain `<ui:Button />`. Leading Label classes are measured in c07-GroupBox.
    classesOf: (target: Target): readonly string[] =>
      target.kind === 'element'
        ? classesOfElement(target.node)
        : resolveControl(target.owner).spec.parts[target.depth]?.classes ?? [],
  };

  // Two contexts, and the order matters. `base` has no states at all and is what
  // the `states` keys are matched against; `ctx` carries the result and is what
  // the stylesheet is matched against. Using one context for both would let a
  // key like `Button:hover` turn itself on.
  const base: MatchContext<Target> = { ...shared, statesOf: () => NO_STATES };
  const { states: stateMap, disabledSubtree } = buildStateMap(doc, base, options, warnings);
  const globalStates = new Set<string>();
  // This API's own input check; no Unity counterpart. Report unknown names once per resolution.
  for (const state of options?.activeStates ?? []) {
    if (isUssState(state)) globalStates.add(state);
    else warnings.push({
      kind: 'malformed', reason: 'invalid-value',
      message: `Unknown state '${state}' in activeStates; it is ignored. Accepted: ${USS_STATES.join(', ')}.`,
    });
  }
  const ctx: MatchContext<Target> = {
    ...shared,
    // e-{toggle,radio,disabled}.json (6000.3.25f1, both themes): forced
    // states belong only to the matched element. SetEnabled disables all parts;
    // the value's Checked bit belongs only to the control and its input.
    statesOf: (target) => {
      if (target.kind === 'element') return stateMap.get(target.node) ?? NO_STATES;
      const states = new Set<string>([disabledSubtree.has(target.owner) ? 'disabled' : 'enabled']);
      for (const state of globalStates) states.add(state);
      if (states.has('disabled')) states.delete('enabled');
      const part = resolveControl(target.owner).spec.parts[target.depth];
      if (isCheckField(target.owner) &&
        part?.classes?.includes(target.owner.name.local === 'Toggle' ? 'unity-toggle__input' : 'unity-radio-button__input') &&
        stateMap.get(target.owner)?.has('checked')) states.add('checked');
      return states;
    },
  };

  const usable: FlatRule[] = [];
  let reportedRoot = false;

  for (const flat of cascadeOrder(doc, theme)) {
    // Built-in rules skip the checks below: they are ours, they cannot contain
    // syntax we do not support, and they are reported when they actually apply
    // to something rather than merely because they exist.
    if (flat.builtin === true) {
      usable.push(flat);
      continue;
    }

    const bad = unsupportedFragment(flat.rule.selectors);
    if (bad !== null) {
      // Reported once per rule rather than once per element it might have hit.
      warnings.push({
        kind: 'unsupported-selector',
        message: `"${bad}": the whole rule is ignored`,
        at: { in: 'uss', sheet: flat.sheet, ...sheetLocation(doc, flat.sheet), span: flat.rule.selectorSpan },
        reason: 'not-uss',
        subject: { kind: 'selector', selector: selectorText(doc, flat), fragment: bad },
        ...warningSource(doc, flat.sheet),
      });
      continue;
    }
    if (!reportedRoot && hasRootPseudo(flat.rule)) {
      reportedRoot = true;
      warnings.push({
        // USS :root means something else than CSS :root, and this preview does what
        // Unity does. Kept as a warning so an author porting CSS is told. It was
        // `version-dependent` until 0.9.0 (U2, decision 2026-12-13).
        kind: 'uss-differs-from-css',
        message:
          ':root matched the element this stylesheet is attached to — the document ' +
          'root, or the TemplateContainer of a template',
        at: { in: 'uss', sheet: flat.sheet, ...sheetLocation(doc, flat.sheet), span: flat.rule.selectorSpan },
        reason: 'matches-unity',
        subject: { kind: 'selector', selector: selectorText(doc, flat), fragment: ':root' },
        ...warningSource(doc, flat.sheet),
      });
    }
    usable.push(flat);
  }

  // Every author declaration is judged by its name once, where it is written —
  // including in rules that match nothing, which can still be wrong. A sheet
  // attached to several template scopes appears once per scope above, so rules
  // are deduplicated by position. Rules dropped for their selector are not
  // judged: the whole rule was already reported.
  const judged = new Set<string>();
  for (const flat of usable) {
    if (flat.builtin === true) continue;
    const key = `${flat.sheet}:${flat.item}`;
    if (judged.has(key)) continue;
    judged.add(key);
    // A state Unity never sets makes its selector unmatchable in Unity and
    // here alike; the rule still runs, so nothing drawn changes.
    const unknownStates = new Set<string>();
    for (const selector of flat.rule.selectors) {
      for (const part of selector.parts) {
        for (const simple of part.simple) {
          if (simple.kind !== 'pseudo' || simple.name === 'root') continue;
          if (!isUssState(simple.name)) unknownStates.add(simple.name);
        }
      }
    }
    for (const name of unknownStates) {
      warnings.push({
        kind: 'unsupported-selector',
        message: name === 'selected'
          // Measured 2026-12-12 (6000.7.0f1, m2/godot-selected.json).
          ? '":selected": not in Unity\'s documented pseudo-classes; Unity 6.7 matches it like :checked, and so does this preview'
          : `":${name}": never matches; Unity sets no such state`,
        at: { in: 'uss', sheet: flat.sheet, ...sheetLocation(doc, flat.sheet), span: flat.rule.selectorSpan },
        ...warningSource(doc, flat.sheet),
        reason: 'not-uss',
        subject: { kind: 'selector', selector: selectorText(doc, flat), fragment: `:${name}` },
      });
    }
    for (const decl of flat.rule.declarations) {
      const found = emptyFallbackWarning(decl.property, decl.value) ?? propertyWarning(decl.property, decl.value);
      if (found === null) continue;
      const warning: Warning = {
        kind: 'unsupported-property',
        ...found,
        at: { in: 'uss', sheet: flat.sheet, ...sheetLocation(doc, flat.sheet), span: decl.span },
        ...warningSource(doc, flat.sheet),
      };
      warnings.push(warning);
      declarationWarnings.set(warning, `${flat.sheet}:${flat.item}`);
    }
  }

  // At-rule blocks the parser keeps verbatim (`@media`, `@keyframes`, ...).
  // `@import` is modelled, and one without a path is already malformed.
  doc.sheets.forEach((sheet, index) => {
    for (const item of sheet.items) {
      if (item.kind !== 'unknown') continue;
      const name = /^@([A-Za-z][\w-]*)/.exec(sheet.source.slice(item.span.start, item.span.end))?.[1];
      if (name === undefined || name === 'import') continue;
      warnings.push({
        kind: 'unsupported-selector',
        message: `@${name}: block ignored`,
        at: { in: 'uss', sheet: index, ...sheetLocation(doc, index), span: item.span },
        ...warningSource(doc, index),
        reason: 'not-uss',
        subject: { kind: 'at-rule', name },
      });
    }
  });

  return { theme, ctx, usable, warnings, declarationWarnings };
}

/**
 * Declarations from the element's own `style` attribute, with absolute spans.
 *
 * Deps/Effects: slices `doc.source` directly rather than using `attr.value`,
 * which is what keeps serialization byte-exact — this is XML attribute text,
 * so a declaration value can still carry `&apos;`/`&amp;`/`&quot;` when a
 * caller reads it. Safe today: the only consumer that reads a value's text
 * rather than just checking for its presence is `background-image`, which
 * decodes at `assetPath()` in render/css-map.ts. If a future consumer reads
 * another declaration's string content — e.g. `-unity-font-definition`, once
 * font asset resolution exists (see issue tracking that) — it must decode at
 * its own point of use the same way, not here: decoding the whole value here
 * would spend the round-trip guarantee this function exists to keep.
 */
function inlineDeclarations(doc: UxmlDocument, node: ElementNode): Declaration[] {
  const attr = node.attributes.find((a) => a.name === 'style');
  if (attr === undefined) return [];
  const start = attributeValueStart(attr);
  if (start === null) return [];
  return parseDeclarationList(doc.source, start, start + attr.value.length);
}

/** Where a computed value was written, as warning fields. */
export type DeclarationLocator = (origin: StyleOrigin) => Pick<Warning, 'at' | 'sourceDocument' | 'nodes'>;

/**
 * Purpose:      turn a computed value's origin back into the text it came from,
 *               so a value-level warning points at one declaration.
 * Ensures:      empty for inherited and built-in values — an inherited value is
 *               reported where it was declared, not on every descendant — and
 *               for a template's inline style, which names its file instead.
 */
export function declarationLocator(doc: UxmlDocument, nodes: ReadonlyMap<string, readonly NodeId[]>): DeclarationLocator {
  let written: Map<NodeId, ElementNode> | null = null;
  const index = (node: ElementNode, into: Map<NodeId, ElementNode>): Map<NodeId, ElementNode> => {
    if (typeof node.sourceDocument !== 'string') into.set(node.derived?.instance ?? node.id, node);
    for (const child of node.children) index(child, into);
    return into;
  };
  return (origin) => {
    if (origin.kind === 'rule') {
      const item = doc.sheets[origin.sheet]?.items[origin.item];
      const decl = item?.kind === 'rule' ? item.rule.declarations[origin.declIndex] : undefined;
      if (decl === undefined) return {};
      return { nodes: [...(nodes.get(`${origin.sheet}:${origin.item}`) ?? [])], at: { in: 'uss', sheet: origin.sheet, ...sheetLocation(doc, origin.sheet), span: decl.span }, ...warningSource(doc, origin.sheet) };
    }
    if (origin.kind === 'inline') {
      if (typeof origin.sourceDocument === 'string') return { sourceDocument: origin.sourceDocument };
      written ??= index(doc.root, new Map());
      const node = written.get(origin.node);
      const decl = node === undefined ? undefined : inlineDeclarations(doc, node)[origin.declIndex];
      return decl === undefined ? {} : { at: { in: 'uxml', span: decl.span } };
    }
    return {};
  };
}

/**
 * Purpose:      every declaration reaching one element, in cascade order.
 * Ensures:      the single place declarations are gathered. `resolveStyles` and
 *               `explainProperty` both go through it, which is what makes the
 *               winner they report necessarily the same one.
 */
function collectCandidates(
  doc: UxmlDocument,
  target: Target,
  prepared: Prepared,
  /** Rules that matched something, for the unreachable-selector warning. */
  matched?: Set<FlatRule>,
  matchedNodes?: Map<string, NodeId[]>,
): Candidate[] {
  const out: Candidate[] = [];
  let order = 0;

  const push = (
    property: string,
    value: string,
    origin: StyleOrigin,
    rank: Rank,
    specificity: Specificity,
    shorthand?: string,
  ): void => {
    out.push({ property, value, origin, rank, specificity, order: order++, winner: false,
      ...(shorthand === undefined ? {} : { shorthand }) });
  };

  // A part's own declarations — what the control fixes about it — are control
  // defaults, so they enter at the theme rank and lose to any author rule. That
  // is the whole point of resolving parts here: `#unity-content-container` in a
  // stylesheet has to be able to override `flex-direction` on the container.
  // Specificity is irrelevant at this rank, so it is left at zero.
  if (target.kind === 'part') {
    const part = resolveControl(target.owner).spec.parts[target.depth];
    for (const [property, value] of Object.entries(part?.style ?? {})) {
      for (const [expanded, v] of expandShorthand(property, value)) {
        push(
          expanded,
          v,
          {
            kind: 'builtin-theme',
            selector: `#${target.name}`,
            property: expanded,
            unityVersion: THEME_UNITY_VERSIONS[prepared.theme],
          },
          Rank.BuiltinTheme,
          [0, 0, 0],
        );
      }
    }
  }

  for (const flat of prepared.usable) {
    if (flat.scope !== undefined && !isWithinScope(target, flat.scope, prepared.ctx)) continue;
    const ruleContext: MatchContext<Target> =
      flat.scope === undefined
        ? prepared.ctx
        : {
            ...prepared.ctx,
            // Unity USS :root names the element this particular stylesheet is
            // attached to. Template sheets are attached to each generated
            // TemplateContainer, not to the entry document root.
            isRoot: (candidate) =>
              candidate.kind === 'element' && candidate.node.id === flat.scope,
          };
    // A rule contributes once however many of its selectors match, and it does
    // so at the specificity of the *most specific* one that matched — not the
    // first in source order. `.a, #b { }` against an element carrying both has
    // to score (1,0,0), or a later `.c` rule wins a tie it should have lost.
    let specificity: Specificity | null = null;
    let states: readonly string[] = [];
    for (const selector of flat.rule.selectors) {
      if (!matchesSelector(selector, target, ruleContext)) continue;
      const candidate = specificityOf(selector);
      if (specificity === null || compareSpecificity(candidate, specificity) > 0) {
        specificity = candidate;
        // Taken from the selector that won, not from the group: `.a, .b:hover`
        // reaching an element through `.a` is not conditional on anything.
        states = statesRequiredBy(selector);
      }
    }
    if (specificity === null) continue;
    matched?.add(flat);
    if (matchedNodes !== undefined && target.kind === 'element' && flat.builtin !== true) {
      const key = `${flat.sheet}:${flat.item}`;
      const ids = matchedNodes.get(key) ?? [];
      if (!ids.includes(target.node.id)) ids.push(target.node.id);
      matchedNodes.set(key, ids);
    }
    flat.rule.declarations.forEach((decl, declIndex) => {
      for (const [property, value, shorthand] of expandForCascade(decl.property, decl.value)) {
        // A theme declaration has no file and no span, so it gets an origin that
        // says so. Writing `{ kind: 'rule', sheet: -1 }` here would hand an
        // editor a location it could follow to nowhere.
        const origin: StyleOrigin =
          flat.builtin === true
            ? {
                kind: 'builtin-theme',
                selector: themeSelectorText(flat.rule, prepared.theme),
                property,
                unityVersion: prepared.theme === 'runtime' && property === '-unity-text-generator'
                  ? RUNTIME_TEXT_VERSION : THEME_UNITY_VERSIONS[prepared.theme],
              }
            : {
                kind: 'rule',
                sheet: flat.sheet,
                item: flat.item,
                declIndex,
                ...(doc.sheets[flat.sheet]?.origin === null ||
                doc.sheets[flat.sheet]?.origin === undefined
                  ? {}
                  : { sourceDocument: doc.sheets[flat.sheet]!.origin }),
                ...(doc.sheets[flat.sheet]?.sourceDocumentFrom === undefined
                  ? {}
                  : { sourceDocumentFrom: doc.sheets[flat.sheet]!.sourceDocumentFrom }),
                // Omitted rather than set to [] when unconditional, so the
                // common case stays the shape it has always been.
                ...(states.length > 0 ? { states } : {}),
              };
        push(property, value, origin, flat.builtin === true ? Rank.BuiltinTheme : Rank.Author, specificity, shorthand);
      }
    });
  }

  // Only elements have a style attribute; a part has no tag to write one on.
  if (target.kind === 'element') {
    const node = target.node;
    inlineDeclarations(doc, node).forEach((decl, declIndex) => {
      for (const [property, value, shorthand] of expandForCascade(decl.property, decl.value)) {
        push(
          property,
          value,
          {
            kind: 'inline',
            node: node.derived?.instance ?? node.sourceNode ?? node.id,
            declIndex,
            ...(typeof node.sourceDocument === 'string'
              ? { sourceDocument: node.sourceDocument }
              : {}),
            ...(node.sourceDocumentFrom === undefined
              ? {}
              : { sourceDocumentFrom: node.sourceDocumentFrom }),
          },
          Rank.Author,
          INLINE_SPECIFICITY,
          shorthand,
        );
      }
    });
  }

  return out;
}

/** Marks and returns the winning candidate per property. */
function pickWinners(candidates: Candidate[]): Map<string, Candidate> {
  const best = new Map<string, Candidate>();
  for (const candidate of candidates) {
    const current = best.get(candidate.property);
    if (current === undefined) {
      best.set(candidate.property, candidate);
      continue;
    }
    // Rank outranks specificity, which outranks source order. Getting these in
    // the wrong sequence is how a control default came to beat an author rule.
    if (candidate.rank !== current.rank) {
      if (candidate.rank > current.rank) best.set(candidate.property, candidate);
      continue;
    }
    const bySpecificity = compareSpecificity(candidate.specificity, current.specificity);
    if (bySpecificity > 0 || (bySpecificity === 0 && candidate.order > current.order)) {
      best.set(candidate.property, candidate);
    }
  }
  for (const candidate of best.values()) candidate.winner = true;
  return best;
}

const VAR_START = /var\(\s*(--[^,)\s]+)\s*([,)])/g;

interface VarReference {
  start: number;
  /** After the closing parenthesis. */
  end: number;
  name: string;
  fallback: string | undefined;
}

/**
 * Purpose:      the first `var()` in a value, up to the parenthesis that closes it.
 * Ensures:      a parenthesis in a function or in a quoted string of the fallback does not
 *               close it. A `var(` that never closes is not a reference, so it stays as written.
 */
function findVar(value: string): VarReference | null {
  for (const match of value.matchAll(VAR_START)) {
    const start = match.index;
    const name = match[1]!;
    const body = start + match[0].length;
    if (match[2] === ')') return { start, end: body, name, fallback: undefined };
    let depth = 1;
    let quote = '';
    for (let i = body; i < value.length; i++) {
      const c = value[i]!;
      if (quote !== '') {
        if (c === '\\') i++;
        else if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '(') depth++;
      else if (c === ')' && --depth === 0) return { start, end: i + 1, name, fallback: value.slice(body, i) };
    }
  }
  return null;
}

/**
 * Purpose:      substitute `var(--x)` against the custom properties in scope.
 * Ensures:      returns null when a reference cannot be satisfied and no usable
 *               fallback was given. CSS drops such a declaration rather than
 *               treating it as empty, and so do we.
 */
function substituteVars(
  value: string,
  lookup: ReadonlyMap<string, string>,
  seen: ReadonlySet<string> = new Set(),
): string | null {
  let out = value;
  for (let guard = 0; guard < 32; guard++) {
    const found = findVar(out);
    if (found === null) return out;

    const { name } = found;
    const fallback = found.fallback?.trim();
    if (seen.has(name)) return null;

    const nested = new Set([...seen, name]);
    const referenced = lookup.get(name);
    const replacement =
      referenced !== undefined
        ? substituteVars(referenced, lookup, nested)
        : fallback !== undefined && fallback.length > 0
          ? substituteVars(fallback, lookup, nested)
          : null;
    if (replacement === null) return null;

    out = out.slice(0, found.start) + replacement + out.slice(found.end);
  }
  return null;
}

/**
 * Purpose:      compute the style of every element in the document.
 * Deps/Effects: reads `doc` only; nothing on the model is mutated.
 * Ensures:      a property absent from a node's map is at its USS default.
 */
export function resolveStyles(doc: UxmlDocument, options?: ResolveOptions): ResolveResult {
  const prepared = prepare(doc, options);
  const warnings: Warning[] = [...prepared.warnings];
  const styles = new Map<NodeId, ComputedStyle>();

  const partStyles = new Map<NodeId, Map<string, ComputedStyle>>();
  /** Rules that reached something. What is left over drives the part warning. */
  const matched = new Set<FlatRule>();
  const matchedNodes = new Map<string, NodeId[]>();

  /**
   * Purpose:      one target's computed style, plus what it hands to children.
   * Deps/Effects: appends var() warnings; records rule matches.
   *
   * Shared by elements and parts on purpose. A part styled through a second
   * code path would be a second cascade, and Step 5's own note about "a second
   * set of USS bugs" applies to the resolver as much as to the layout.
   */
  const computeFor = (
    target: Target,
    inherited: ReadonlyMap<string, ComputedValue>,
    nodeForWarnings: NodeId,
  ): { computed: Map<string, ComputedValue>; forChildren: Map<string, ComputedValue> } => {
    const candidates = collectCandidates(doc, target, prepared, matched, matchedNodes);
    const own = pickWinners(candidates);

    // Custom properties are resolved first: an ordinary value may reference one,
    // and a custom property may itself reference another.
    const customs = new Map<string, string>();
    for (const [property, entry] of inherited) {
      if (property.startsWith('--')) customs.set(property, entry.value);
    }
    for (const [property, entry] of own) {
      if (property.startsWith('--')) customs.set(property, entry.value);
    }

    const computed = new Map<string, ComputedValue>();
    for (const [property, entry] of inherited) computed.set(property, entry);

    for (const [property, candidate] of own) {
      const substituted = substituteVars(candidate.value, customs);
      if (substituted === null) {
        warnings.push({
          kind: 'unsupported-property',
          message: `${property}: var() reference could not be resolved; declaration dropped`,
          node: nodeForWarnings,
          reason: 'invalid-value',
          subject: { kind: 'property', property, value: candidate.value },
        });
        continue;
      }
      // The shorthand is split now that its variables are known (expandForCascade).
      const split = candidate.shorthand === undefined ? substituted
        : expandShorthand(candidate.shorthand, substituted).find(([p]) => p === property)?.[1] ?? substituted;
      computed.set(property, { value: split, origin: candidate.origin });
    }

    // A direct declaration always beats an inherited one, so children are handed
    // these final values rather than a merge of anything else.
    const forChildren = new Map<string, ComputedValue>();
    for (const [property, entry] of computed) {
      if (!isInherited(property)) continue;
      forChildren.set(property, {
        value: entry.value,
        origin: { kind: 'inherited', from: nodeForWarnings, origin: entry.origin },
      });
    }
    return { computed, forChildren };
  };

  /**
   * Purpose:      walk the document, resolving elements and their control parts.
   * Ensures:      a part is resolved between its owner and the owner's children,
   *               so inheritance flows owner -> parts -> children exactly as it
   *               does through Unity's real hierarchy.
   */
  /** Inline declarations already judged, keyed by where they were written. */
  const judgedInline = new Set<string>();
  const judgeInline = (node: ElementNode): void => {
    const written = node.derived?.instance ?? node.sourceNode ?? node.id;
    const template = typeof node.sourceDocument === 'string' ? node.sourceDocument : null;
    inlineDeclarations(doc, node).forEach((decl, declIndex) => {
      const found = propertyWarning(decl.property, decl.value);
      if (found === null) return;
      // Two instances of one template share the declaration they came from.
      const key = `${node.sourceDocument ?? ''}#${written}#${declIndex}`;
      if (judgedInline.has(key)) return;
      judgedInline.add(key);
      warnings.push({
        kind: 'unsupported-property',
        ...found,
        node: node.id,
        // A span is only meaningful in the entry document's own text; a
        // template's declaration names its file instead.
        ...(template !== null
          ? { sourceDocument: template }
          : { at: { in: 'uxml' as const, span: decl.span } }),
      });
    });
  };

  const visit = (node: ElementNode, inherited: ReadonlyMap<string, ComputedValue>): void => {
    judgeInline(node);
    const self = computeFor({ kind: 'element', node }, inherited, node.id);
    styles.set(node.id, self.computed);

    // Children hang off the innermost part when the control builds any, so what
    // they inherit has to come through the parts rather than around them.
    let downstream = self.forChildren;
    const chain = resolveControl(node).spec.parts;
    if (chain.length > 0) {
      const byName = new Map<string, ComputedStyle>();
      const inheritance = new Map<number, Map<string, ComputedValue>>();
      chain.forEach((part, depth) => {
        if (part.kind === 'leading-text' && !partTextOf(node, part)) return;
        const resolved = computeFor(
          { kind: 'part', owner: node, name: part.name, depth },
          inheritance.get(partParentIndex(chain, depth) ?? -1) ?? self.forChildren,
          node.id,
        );
        byName.set(part.name, resolved.computed);
        inheritance.set(depth, resolved.forChildren);
        // c07-GroupBox: the title's style must not flow into its following siblings.
        if (part.kind !== 'leading-text') downstream = resolved.forChildren;
      });
      partStyles.set(node.id, byName);
    }

    for (const child of node.children) visit(child, downstream);
  };

  visit(doc.root, new Map());

  // A rule aiming at a Unity-internal name that reached nothing is not an
  // unused rule — it is a rule that could not work. Reported because the
  // alternative is the silent loss rule 6 exists to prevent: with root A fixed
  // this still happens for controls drawn as fallbacks, which have no parts at
  // all, so `#unity-text-input { padding: 4px }` goes on doing nothing.
  for (const flat of prepared.usable) {
    if (flat.builtin === true || matched.has(flat)) continue;
    const fragments = unityFragmentsIn(flat.rule.selectors);
    if (fragments.length === 0) continue;
    warnings.push({
      kind: 'unsupported-selector',
      message:
        `${fragments.join(', ')} matched nothing; only ${supportedControlNames().join(', ')} ` +
        'are drawn with the parts these names refer to',
      at: { in: 'uss', sheet: flat.sheet, ...sheetLocation(doc, flat.sheet), span: flat.rule.selectorSpan },
      reason: 'not-rendered',
      subject: { kind: 'selector', selector: selectorText(doc, flat), fragment: fragments.join(', ') },
      ...warningSource(doc, flat.sheet),
    });
  }

  for (const [warning, key] of prepared.declarationWarnings) {
    warning.nodes = matchedNodes.get(key) ?? [];
  }
  const checkedNodes = new Set<NodeId>();
  const collectChecked = (node: ElementNode): void => {
    if (prepared.ctx.statesOf({ kind: 'element', node }).has('checked')) checkedNodes.add(node.id);
    node.children.forEach(collectChecked);
  };
  collectChecked(doc.root);
  return { styles, partStyles, warnings, matchedNodes, checkedNodes };
}

/**
 * Purpose:      every declaration that competed for one property on one element.
 * Ensures:      the entry marked `winner` is the one `resolveStyles` chose;
 *               both call `collectCandidates` and `pickWinners`.
 *
 * This is what an editor asks before offering "change the inline style, or edit
 * the rule?". Nothing precomputes it: a stored candidate list would go stale the
 * moment a rule changed, and a stale answer here rewrites the wrong file.
 */
export function explainProperty(
  doc: UxmlDocument,
  node: ElementNode,
  property: string,
  options?: ResolveOptions,
): Candidate[] {
  const prepared = prepare(doc, options);
  const candidates = collectCandidates(doc, { kind: 'element', node }, prepared).filter(
    (c) => c.property === property,
  );
  pickWinners(candidates);
  return candidates;
}
