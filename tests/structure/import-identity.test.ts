// @vitest-environment node

/**
 * `resolveImport` may return `{ text, id }`. The id says which file the text came from, and the
 * core passes it back as `from`. The URL alone cannot do that from the second level on: two
 * parents can write the same `@import "Base.uss"` and mean two files. Issue #24.
 *
 * Expected values come from the file layout below: a reference is relative to the file that
 * contains it. They were written before the implementation.
 */

import { describe, expect, it } from 'vitest';

import { expandTemplates, parse, resolveStyles } from '../../src/index';
import type { ResolvedImport } from '../../src/index';
import type { ElementNode, UxmlDocument } from '../../src/model/types';

const uxml = (body: string): string => `<ui:UXML xmlns:ui="UnityEngine.UIElements">${body}</ui:UXML>`;

const folder = (path: string | null): string => (path === null ? '' : path.slice(0, path.lastIndexOf('/') + 1));

function host(files: Record<string, string>) {
  const calls: Array<[string, string | null]> = [];
  const resolveImport = (url: string, from: string | null): ResolvedImport | null => {
    calls.push([url, from]);
    const id = folder(from) + url;
    const text = files[id];
    return text === undefined ? null : { text, id };
  };
  return { calls, resolveImport };
}

function named(document: UxmlDocument, name: string): ElementNode {
  const visit = (node: ElementNode): ElementNode | undefined =>
    node.attributes.some((item) => item.name === 'name' && item.value === name)
      ? node
      : node.children.map(visit).find((found) => found !== undefined);
  return visit(document.root)!;
}

const width = (document: UxmlDocument, name: string): string | undefined =>
  resolveStyles(document).styles.get(named(document, name).id)?.get('width')?.value;

describe('resolveImport: { text, id } for stylesheets', () => {
  const files = {
    'a/Common.uss': '@import url("Base.uss");',
    'b/Common.uss': '@import url("Base.uss");',
    'a/Base.uss': '@import url("Leaf.uss");',
    'b/Base.uss': '@import url("Leaf.uss");',
    'a/Leaf.uss': '.a { width: 10px; }',
    'b/Leaf.uss': '.b { width: 20px; }',
  };
  const source = uxml(
    '<Style src="a/Common.uss" /><Style src="b/Common.uss" />' +
      '<ui:VisualElement name="one" class="a" /><ui:VisualElement name="two" class="b" />',
  );

  it('loads both three-level chains that use the same relative names', () => {
    const { calls, resolveImport } = host(files);
    const document = parse(source, undefined, { resolveImport });
    expect(calls).toEqual([
      ['a/Common.uss', null],
      ['b/Common.uss', null],
      ['Base.uss', 'a/Common.uss'],
      ['Base.uss', 'b/Common.uss'],
      ['Leaf.uss', 'a/Base.uss'],
      ['Leaf.uss', 'b/Base.uss'],
    ]);
    expect(document.warnings).toEqual([]);
    expect(document.sheets.map((sheet) => sheet.origin)).toEqual([
      'a/Common.uss', 'b/Common.uss', 'a/Base.uss', 'b/Base.uss', 'a/Leaf.uss', 'b/Leaf.uss',
    ]);
    expect([width(document, 'one'), width(document, 'two')]).toEqual(['10px', '20px']);
  });

  it('reports the id as `from` and as the location of the sheet', () => {
    const { resolveImport } = host({
      'a/Common.uss': '@import url("sub/Base.uss");',
      'a/sub/Base.uss': '@import url("Gone.uss");',
    });
    const [warning] = parse(uxml('<Style src="a/Common.uss" />'), undefined, { resolveImport }).warnings;
    expect(warning).toMatchObject({
      kind: 'import-unresolved',
      subject: { kind: 'import', url: 'Gone.uss', from: 'a/sub/Base.uss' },
      at: { in: 'uss', url: 'a/sub/Base.uss', from: 'a/Common.uss' },
    });
  });

  it('uses the id of a <Style src> sheet, not its URL', () => {
    const calls: Array<[string, string | null]> = [];
    const document = parse(uxml('<Style src="../Main.uss" />'), undefined, {
      resolveImport: (url, from) => {
        calls.push([url, from]);
        return url === '../Main.uss' ? { text: '@import "b.uss";', id: 'Assets/UI/Main.uss' } : '';
      },
    });
    expect(calls).toEqual([['../Main.uss', null], ['b.uss', 'Assets/UI/Main.uss']]);
    expect(document.sheets[0]!.origin).toBe('Assets/UI/Main.uss');
  });

  it('ends an import cycle', () => {
    const { calls, resolveImport } = host({ 'x/a.uss': '@import "b.uss";', 'x/b.uss': '@import "a.uss";' });
    const document = parse(uxml('<Style src="x/a.uss" />'), undefined, { resolveImport });
    expect(calls).toHaveLength(3);
    expect(document.warnings).toEqual([]);
  });

  it('ends with one warning when the host gives one file a new id each time', () => {
    let count = 0;
    const document = parse(uxml('<Style src="a.uss" />'), undefined, {
      resolveImport: () => ({ text: '@import "a.uss"; @import "b.uss";', id: `id-${count++}` }),
    });
    expect(count).toBeLessThanOrEqual(1001);
    expect(document.warnings).toHaveLength(1);
    expect(document.warnings[0]).toMatchObject({ kind: 'import-unresolved' });
    expect(document.warnings[0]!.message).toContain('1000');
  });

  it('treats an empty id like a plain string', () => {
    const calls: Array<[string, string | null]> = [];
    parse(uxml('<Style src="a.uss" />'), undefined, {
      resolveImport: (url, from) => {
        calls.push([url, from]);
        return url === 'a.uss' ? { text: '@import "b.uss";', id: '' } : '';
      },
    });
    expect(calls).toEqual([['a.uss', null], ['b.uss', 'a.uss']]);
  });

  it('warns and does not throw when the host returns a value of another shape', () => {
    const resolveImport = (() => Promise.resolve('.a {}')) as never;
    const document = parse(uxml('<Style src="a.uss" />'), undefined, { resolveImport });
    expect(document.warnings.map((warning) => warning.kind)).toEqual(['import-unresolved']);
  });
});

describe('resolveImport: { text, id } for templates', () => {
  const files = {
    'ui/Outer.uxml': uxml('<ui:Template name="Inner" src="parts/Inner.uxml" /><ui:Instance template="Inner" />'),
    'ui/parts/Inner.uxml': uxml(
      '<Style src="Inner.uss" /><ui:Template name="Leaf" src="Leaf.uxml" />' +
        '<ui:VisualElement name="inner" class="w" /><ui:Instance template="Leaf" />',
    ),
    'ui/parts/Inner.uss': '.w { width: 30px; }',
    'ui/parts/Leaf.uxml': uxml('<ui:Label name="leaf" />'),
  };

  it('resolves a nested template and its stylesheet from the file that names them', () => {
    const { calls, resolveImport } = host(files);
    const parsed = parse(
      uxml('<ui:Template name="Outer" src="ui/Outer.uxml" /><ui:Instance template="Outer" />'),
      undefined,
      { resolveImport },
    );
    const { document, warnings } = expandTemplates(parsed);
    expect(calls).toEqual([
      ['ui/Outer.uxml', null],
      ['parts/Inner.uxml', 'ui/Outer.uxml'],
      ['Inner.uss', 'ui/parts/Inner.uxml'],
      ['Leaf.uxml', 'ui/parts/Inner.uxml'],
    ]);
    expect(warnings).toEqual([]);
    expect(width(document, 'inner')).toBe('30px');
    expect(named(document, 'leaf')).toMatchObject({
      sourceDocument: 'ui/parts/Leaf.uxml',
      sourceDocumentFrom: 'ui/parts/Inner.uxml',
    });
  });

  it('ends when the host gives one template a new id each time', () => {
    // Each T holds two more, so without a limit this is 2^32 Instances.
    let count = 0;
    const self = uxml(
      '<ui:Template name="T" src="T.uxml" /><ui:Instance template="T" /><ui:Instance template="T" />' +
        '<ui:Template name="U" src="U.uxml" /><ui:Instance template="U" />',
    );
    const parsed = parse(self, undefined, { resolveImport: () => ({ text: self, id: `id-${count++}` }) });
    const { warnings } = expandTemplates(parsed);
    expect(warnings.filter((warning) => warning.message.includes('10000'))).toHaveLength(1);
  });
});
