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

/** `a/b/../c.uss` -> `a/c.uss`, so that one file has one id. */
const normalized = (path: string): string => {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') out.pop();
    else if (part !== '.') out.push(part);
  }
  return out.join('/');
};

const folder = (path: string | null): string => (path === null ? '' : path.slice(0, path.lastIndexOf('/') + 1));

function host(files: Record<string, string>) {
  const calls: Array<[string, string | null]> = [];
  const resolveImport = (url: string, from: string | null): ResolvedImport | null => {
    calls.push([url, from]);
    const id = url.startsWith('/') ? url : normalized(folder(from) + url);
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

  it('ends an import cycle at the file that started it, in any spelling', () => {
    const { calls, resolveImport } = host({ 'x/a.uss': '@import "y/b.uss";', 'x/y/b.uss': '@import "../a.uss";' });
    const document = parse(uxml('<Style src="x/a.uss" />'), undefined, { resolveImport });
    expect(calls).toHaveLength(3);
    expect(document.sheets.map((sheet) => sheet.origin)).toEqual(['x/a.uss', 'x/y/b.uss']);
    expect(document.warnings).toEqual([]);
  });

  it('reports no importer for a <Style src> sheet that a cycle leads back to', () => {
    const { resolveImport } = host({ 'a.uss': '@import "b.uss"; @import "Gone.uss";', 'b.uss': '@import "a.uss";' });
    const { warnings } = parse(uxml('<Style src="a.uss" />'), undefined, { resolveImport });
    expect(warnings.map((warning) => warning.at)).toMatchObject([{ url: 'a.uss', from: null }]);
  });

  it('does not take a URL for an id when a host returns both shapes', () => {
    const document = parse(uxml('<Style src="Main.uss" />'), undefined, {
      resolveImport: (url) => {
        if (url === 'Main.uss') return '@import "first.uss"; @import "second.uss";';
        return url === 'first.uss' ? { text: '.a {}', id: 'second.uss' } : '.b {}';
      },
    });
    expect(document.sheets.map((sheet) => sheet.source)).toContain('.b {}');
  });

  // Two <Style> sheets, and the first one is in a cycle. The second imports the first in several spellings.
  it.each(['/A.uss', './A.uss', 'A.uss'])('shares a <Style src> file with an import from another sheet as %s', (again) => {
    const files: Record<string, string> = {
      'A.uss': '@import "B.uss"; .t { width: 11px; }',
      'B.uss': '@import "A.uss";',
      'C.uss': `@import "M.uss"; @import "${again}";`,
      'M.uss': '.t { width: 22px; }',
    };
    const resolveImport = (url: string): ResolvedImport => {
      const id = url.replace(/^\.?\//, '');
      return { text: files[id]!, id };
    };
    const t = (name: string): string => `<ui:VisualElement name="${name}" class="t" />`;
    const both = parse(uxml(`<Style src="A.uss" /><Style src="C.uss" />${t('one')}`), undefined, { resolveImport });
    expect(both.sheets.map((sheet) => sheet.origin)).toEqual(['A.uss', 'C.uss', 'B.uss', 'M.uss']);
    expect(both.warnings).toEqual([]);
    // C names A after M, and the last place counts (v0100/dup-import.json, t-style).
    expect(width(both, 'one')).toBe('11px');

    // The same in a scope of its own.
    const apart = parse(
      uxml(
        `<ui:VisualElement><Style src="A.uss" />${t('one')}</ui:VisualElement>` +
          `<ui:VisualElement><Style src="C.uss" />${t('two')}</ui:VisualElement>`,
      ),
      undefined,
      { resolveImport },
    );
    expect(apart.sheets).toHaveLength(4);
    expect([width(apart, 'one'), width(apart, 'two')]).toEqual(['11px', '11px']);
  });

  it('keeps one sheet for each <Style src>, as for a string result', () => {
    const files: Record<string, string> = { 'x.uss': '.t { width: 1px; }', 'y.uss': '.t { width: 2px; }' };
    const source = uxml('<Style src="x.uss" /><Style src="y.uss" /><Style src="x.uss" /><ui:VisualElement name="t" class="t" />');
    const byId = parse(source, undefined, { resolveImport: (url) => ({ text: files[url]!, id: url }) });
    const byUrl = parse(source, undefined, { resolveImport: (url) => files[url]! });
    expect([width(byId, 't'), width(byUrl, 't')]).toEqual(['1px', '1px']);
  });

  it('applies two <Style src> files in the order they are written', () => {
    const files: Record<string, string> = { 'x.uss': '.t { width: 1px; }', 'y.uss': '.t { width: 2px; }' };
    const of = (first: string, second: string): string | undefined => width(parse(
      uxml(`<Style src="${first}" /><Style src="${second}" /><ui:VisualElement name="t" class="t" />`),
      undefined, { resolveImport: (url) => files[url]! },
    ), 't');
    expect([of('x.uss', 'y.uss'), of('y.uss', 'x.uss')]).toEqual(['2px', '1px']);
  });

  // The spelling of an import must not change the result. The later import counts
  // (v0100/dup-import.json, t-same and t-dot).
  it.each(['x.uss', './x.uss', '../ui/x.uss'])('loads a file once when it is imported again as %s', (again) => {
    const { resolveImport } = host({
      'ui/Main.uss': `@import "x.uss"; @import "mid.uss"; @import "${again}";`,
      'ui/x.uss': '.t { width: 11px; }',
      'ui/mid.uss': '.t { width: 22px; }',
    });
    const document = parse(
      uxml('<Style src="ui/Main.uss" /><ui:VisualElement name="t" class="t" />'), undefined, { resolveImport },
    );
    expect(document.sheets).toHaveLength(3);
    expect(width(document, 't')).toBe('11px');
  });

  it('applies one shared file in each scope that imports it', () => {
    const { resolveImport } = host({
      'a/Main.uss': '@import "../Shared.uss";',
      'b/c/Main.uss': '@import "../../Shared.uss";',
      'Shared.uss': '@import "Gone.uss"; .t { width: 5px; }',
    });
    const scope = (src: string, name: string): string =>
      `<ui:VisualElement><Style src="${src}" /><ui:VisualElement name="${name}" class="t" /></ui:VisualElement>`;
    const document = parse(uxml(scope('a/Main.uss', 'one') + scope('b/c/Main.uss', 'two')), undefined, { resolveImport });
    expect(document.sheets).toHaveLength(3);
    expect([width(document, 'one'), width(document, 'two')]).toEqual(['5px', '5px']);
    expect(document.warnings.filter((warning) => warning.kind === 'import-unresolved')).toHaveLength(1);
  });

  it.each(['id', 'string'])('does not apply a file of the same name from elsewhere when an import fails (%s)', (mode) => {
    const files: Record<string, string> = {
      'Main.uss': '@import "Base.uss";',
      'Base.uss': '.t { width: 88px; }',
      'sub/Main.uss': '@import "Base.uss";',
    };
    const { resolveImport } = host(files);
    const document = parse(
      uxml(
        '<ui:VisualElement><Style src="Main.uss" /><ui:VisualElement name="one" class="t" /></ui:VisualElement>' +
          '<ui:VisualElement><Style src="sub/Main.uss" /><ui:VisualElement name="two" class="t" /></ui:VisualElement>',
      ),
      undefined,
      { resolveImport: mode === 'id' ? resolveImport : (url, from) => resolveImport(url, from)?.text ?? null },
    );
    expect(document.warnings).toHaveLength(1);
    expect(document.warnings[0]).toMatchObject({
      kind: 'import-unresolved', subject: { url: 'Base.uss', from: 'sub/Main.uss' },
    });
    expect([width(document, 'one'), width(document, 'two')]).toEqual(['88px', undefined]);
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

  it('stops a template cycle before it repeats a file, in any spelling', () => {
    const { calls, resolveImport } = host({
      'ui/Outer.uxml': uxml(
        '<ui:Label name="outer" /><ui:Template name="Inner" src="sub/Inner.uxml" /><ui:Instance template="Inner" />',
      ),
      'ui/sub/Inner.uxml': uxml('<ui:Template name="Again" src="../Outer.uxml" /><ui:Instance template="Again" />'),
    });
    const { document, warnings } = expandTemplates(
      parse(uxml('<ui:Template name="Outer" src="ui/Outer.uxml" /><ui:Instance template="Outer" />'), undefined, { resolveImport }),
    );
    expect(calls).toHaveLength(3);
    expect(warnings.map((warning) => warning.kind)).toEqual(['template-cycle']);
    expect(warnings[0]!.message).toContain('Outer@ui/Outer.uxml -> Inner@sub/Inner.uxml -> Again@../Outer.uxml');
    expect(JSON.stringify(document.root).match(/"value":"outer"/g)).toHaveLength(1);
  });

  it('loads a template once, and warns once, when two spellings lead to it', () => {
    const { resolveImport } = host({ 'ui/T.uxml': uxml('<Style src="T.uss" /><Style src="Gone.uss" />'), 'ui/T.uss': '.t {}' });
    const { document, warnings } = expandTemplates(
      parse(
        uxml(
          '<ui:Template name="A" src="ui/T.uxml" /><ui:Template name="B" src="./ui/T.uxml" />' +
            '<ui:Instance template="A" /><ui:Instance template="B" />',
        ),
        undefined,
        { resolveImport },
      ),
    );
    expect(document.root.children.map((child) => child.name.local)).toEqual(['TemplateContainer', 'TemplateContainer']);
    expect(document.sheets).toHaveLength(1);
    expect(warnings.map((warning) => warning.kind)).toEqual(['import-unresolved']);
  });

  it('reports the `from` that the host received', () => {
    const { calls, resolveImport } = host({
      'ui/T.uxml': uxml('<Style src="Gone.uss" /><Style src="a.uss" /><Style src="b.uss" />'),
      'ui/a.uss': '@import "/S.uss";',
      'ui/b.uss': '@import "/S.uss";',
      '/S.uss': '@import "Lost.uss";',
    });
    const { document, warnings } = expandTemplates(
      parse(uxml('<ui:Template name="T" src="ui/T.uxml" /><ui:Instance template="T" />'), undefined, { resolveImport }),
    );
    expect(calls).toContainEqual(['Gone.uss', 'ui/T.uxml']);
    expect(warnings[0]!.subject).toEqual({ kind: 'import', url: 'Gone.uss', from: 'ui/T.uxml' });
    // Both sheets import /S.uss, and only the first import reaches the host.
    expect(calls.filter(([url]) => url === '/S.uss')).toEqual([['/S.uss', 'ui/a.uss']]);
    expect(warnings[1]!.at).toMatchObject({ url: '/S.uss', from: 'ui/a.uss' });
    expect(document.sheets.find((sheet) => sheet.origin === '/S.uss')!.sourceDocumentFrom).toBe('ui/a.uss');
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
