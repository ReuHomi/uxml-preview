/**
 * var() with a fallback that has parentheses of its own (issue #47).
 *
 * Only the boundary of one var() is tested here. Its closing parenthesis is the one that matches
 * its opening one; that is syntax, and no Unity dump is needed for it. Which fallbacks Unity 6.7
 * accepts, and what an empty fallback does, is unmeasured and stays open in issue #47.
 */
import { describe, expect, it } from 'vitest';

import { parse, resolveStyles } from '../../src/index';

function read(property: string, value: string, tokens = ''): string | undefined {
  const doc = parse(
    '<ui:UXML xmlns:ui="UnityEngine.UIElements"><ui:Label class="x" /></ui:UXML>',
    `.x { ${tokens} ${property}: ${value}; }`,
  );
  const entry = resolveStyles(doc).styles.get(doc.root.children[0]!.id)?.get(property);
  return entry?.origin.kind === 'rule' ? entry.value : undefined;
}

describe('a defined token replaces the whole var(), fallback included', () => {
  it.each([
    'var(--c, rgb(1, 2, 3))',
    'var(--c, rgba(255, 255, 255, 0.5))',
    'var(--c, var(--d))',
    'var(--c, var(--d, rgb(1, 2, 3)))',
  ])('%s', (value) => {
    expect(read('color', value, '--c: #ff0000;')).toBe('#ff0000');
  });

  it('and the text after the var() stays', () => {
    expect(read('background-image', 'linear-gradient(var(--a, rgb(1, 1, 1)), var(--b, rgb(2, 2, 2)))', '--a: #111111;'))
      .toBe('linear-gradient(#111111, rgb(2, 2, 2))');
  });
});

describe('a fallback is used whole', () => {
  it('with two functions side by side in it', () => {
    const gradient = 'linear-gradient(90deg, rgb(0, 0, 0), rgb(1, 1, 1))';
    expect(read('background-image', `var(--none, ${gradient})`)).toBe(gradient);
  });

  it('with a parenthesis inside a quoted path', () => {
    expect(read('background-image', 'var(--none, url("a)b.png"))')).toBe('url("a)b.png")');
    expect(read('background-image', 'var(--i, url("a)b.png"))', '--i: none;')).toBe('none');
  });
});
