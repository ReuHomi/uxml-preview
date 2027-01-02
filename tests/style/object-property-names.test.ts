/** A property name that JavaScript objects also have must warn like any unknown name, and must not throw (rule 6). */
import { describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';

describe('a USS property with the name of an Object member', () => {
  it.each(['constructor: 5px', 'constructor: var(--x)', 'valueOf: 1px 2px'])('%s', (declaration) => {
    const doc = parse('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:Label class="x" /></ui:UXML>', `.x { ${declaration}; }`);
    expect(resolveStyles(doc).warnings.map((w) => w.reason)).toContain('not-uss');
  });
});
