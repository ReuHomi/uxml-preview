import type { ElementNode, Warning } from '../model/types';
import { INITIAL, parseLength } from '../render/values';
import type { Length } from '../render/values';
import type { ComputedStyle, ComputedValue, DeclarationLocator } from '../style/resolve';

/** The computed value of a property, or its USS initial value; '' when it has neither. */
export function read(style: ComputedStyle, property: string): string {
  return style.get(property)?.value ?? INITIAL[property] ?? '';
}

/** Reads values out of computed styles and reports the ones layout cannot use. */
export type StyleReader = ReturnType<typeof createStyleReader>;

/**
 * Deps/Effects: the returned functions append to `warnings`, in call order.
 */
export function createStyleReader(warnings: Warning[], locate: DeclarationLocator | undefined) {
  function warn(
    message: string,
    node: ElementNode,
    detail: Pick<Warning, 'reason' | 'subject'>,
    from?: ComputedValue,
  ): void {
    // Reported where it was declared, never again on each descendant.
    if (from?.origin.kind === 'inherited') return;
    warnings.push({
      kind: 'unsupported-property',
      message,
      node: node.id,
      ...detail,
      ...(from === undefined ? {} : (locate?.(from.origin) ?? {})),
    });
  }

  // Template clones retain inline origins, including their source document.
  // Measured 2026-10-15: tests/layout/unity/<version>/probe-editor/aspect.json
  // and inline-poison.json (6000.0.40f1, 6000.3.25f1).
  function warnValue(
    style: ComputedStyle,
    property: string,
    node: ElementNode,
    problem: string,
    reason: Warning['reason'],
    dropsFileInline: boolean,
  ): void {
    const from = style.get(property);
    const dropsInline = dropsFileInline && from?.origin.kind === 'inline';
    warn(
      `${property}: ${problem}${dropsInline ? '; Unity drops every inline style in that UXML file' : ''}`,
      node,
      {
        ...(reason === undefined ? {} : { reason: dropsInline ? 'invalid-value' : reason }),
        subject: { kind: 'property', property, value: read(style, property),
          ...(dropsInline ? { unityEffect: { kind: 'file-inline-dropped', versions: ['6000.0', '6000.3'] } } : {}),
        },
      },
      from,
    );
  }

  function length(style: ComputedStyle, property: string, node: ElementNode): Length | null {
    const text = read(style, property);
    if (text === '') return null;
    const { length: parsed, problem, reason, code } = parseLength(text);
    if (problem !== undefined) {
      warnValue(style, property, node, problem, reason, code === 'unsupported-unit');
    }
    return parsed;
  }

  return { warn, warnValue, length };
}
