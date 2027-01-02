// @vitest-environment node

/**
 * The playground is a host, so its `resolveImport` follows the rule it shows to others: a reference
 * is relative to the file that contains it, one file has one id, and a missing file is null. A file
 * of the same name in another folder is never a substitute.
 */

import { describe, expect, it } from 'vitest';

import { resolveExampleImport } from '../../playground/examples';

const files = { 'Base.uss': 'root', 'Parts/Card.uss': 'card', 'Parts/Icons/Icon.uss': 'icon', 'Assets/UI/Menu.uss': 'menu' };

describe('resolveExampleImport', () => {
  it.each([
    ['Base.uss', null, 'Base.uss'],
    ['./Base.uss', null, 'Base.uss'],
    ['Card.uss', 'Parts/Card.uxml', 'Parts/Card.uss'],
    ['./Card.uss', 'Parts/Card.uxml', 'Parts/Card.uss'],
    ['../Base.uss', 'Parts/Card.uxml', 'Base.uss'],
    ['../../Base.uss', 'Parts/Icons/Icon.uss', 'Base.uss'],
    ['/Base.uss', 'Parts/Card.uxml', 'Base.uss'],
    ['/Assets/UI/Menu.uss', 'Parts/Card.uxml', 'Assets/UI/Menu.uss'],
    ['project://database/Assets/UI/Menu.uss', 'Parts/Card.uxml', 'Assets/UI/Menu.uss'],
    ['project://database/Assets/UI/Menu.uss?fileID=7433441132597879392&type=3#Menu', null, 'Assets/UI/Menu.uss'],
  ])('reads %s from %s as %s', (url, from, id) => {
    expect(resolveExampleImport(files, url, from)).toEqual({ text: files[id as keyof typeof files], id });
  });

  it.each([
    ['Base.uss', 'Parts/Card.uxml'],
    ['../Base.uss', null],
    ['../../Base.uss', 'Parts/Card.uxml'],
    ['Gone.uss', null],
    ['toString', null],
  ])('does not find %s from %s', (url, from) => {
    expect(resolveExampleImport(files, url, from)).toBeNull();
  });
});
