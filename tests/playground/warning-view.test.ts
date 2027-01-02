import { describe, expect, it } from 'vitest';

import { describeWarning } from '../../playground/warnings';
import { parse, resolveStyles } from '../../src/index';

describe('describeWarning', () => {
  it('names the whole USS file for an empty var() fallback, not the inline styles', () => {
    const doc = parse('<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:Label class="x" /></ui:UXML>', '.x { color: var(--c, ); }');
    const details = resolveStyles(doc).warnings.flatMap((w) => describeWarning(w).details);
    expect(details).toContain('Unity 6000.7: the USS file is not imported, so none of its rules apply.');
    expect(details.join()).not.toContain('inline');
  });
});
