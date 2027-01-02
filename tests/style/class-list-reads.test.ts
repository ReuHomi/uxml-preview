/**
 * #51: matching reads the `class` attribute of an element a fixed number of times, not once per
 * rule. 500 rules on 500 elements spent more than half of `resolveStyles` on splitting class lists.
 */
import { describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';
import type { ElementNode } from '../../src/model/types';

function classReads(rules: number): number {
  const uss = Array.from({ length: rules }, (_, i) => `.r${i} { width: ${i}px; }`).join('\n');
  const doc = parse('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:Label class="r1 r2" /></ui:UXML>', uss);
  const attribute = (doc.root.children[0] as ElementNode).attributes.find((a) => a.name === 'class')!;
  let reads = 0;
  const { value } = attribute;
  Object.defineProperty(attribute, 'value', { get: () => { reads++; return value; } });
  const { styles } = resolveStyles(doc);
  expect(styles.get(doc.root.children[0]!.id)?.get('width')?.value).toBe('2px');
  return reads;
}

describe('class list reads while matching', () => {
  it('does not depend on the number of rules', () => {
    expect(classReads(200)).toBe(classReads(10));
  });
});
