// S1. Expectations come from SVG 1.1 (structure, coordinates, painting)
// and Unity 6000.7 "Work with vector graphics", not browser error recovery.
// These tests specify the static subset. They do not measure Unity pixels.
import { describe, expect, it } from 'vitest';
import { prepareSvg } from '../../src/svg';

const ns = 'http://www.w3.org/2000/svg';
const path = '<path d="M1,1L8 1 4 8Z" fill="white"/>';
const icon = (body = path, attrs = '') => '<svg xmlns="' + ns + '" ' + attrs + '>' + body + '</svg>';
function accepted(source: string) {
  const result = prepareSvg(source);
  if (!result.ok) throw new Error(JSON.stringify(result));
  const xml = decodeURIComponent(result.url.split(',')[1]!);
  const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
  expect(doc.documentElement.namespaceURI).toBe(ns);
  expect(doc.documentElement.localName).toBe('svg');
  return { ...result, xml, doc };
}

describe('prepareSvg: intrinsic dimensions', () => {
  it('does not turn a user coordinate system into pixel dimensions', () => {
    const r = accepted(icon(path, 'viewBox="-4, -2 32 16" width="100%"'));
    expect(r.width).toBeUndefined();
    expect(r.height).toBeUndefined();
    expect(r.aspectRatio).toBe(2);
    expect(accepted(icon()).aspectRatio).toBeUndefined();
  });
  it('keeps one known axis and distinguishes the viewport from the viewBox', () => {
    const r = accepted(icon(path, 'width="3.2e1px" viewBox="0 0 24 24"'));
    expect(r.width).toBe(32);
    expect(r.height).toBeUndefined();
    expect(r.aspectRatio).toBe(1);
    expect(accepted(icon(path, 'width="32" height="16px" viewBox="0 0 24 24"')))
      .toMatchObject({ width: 32, height: 16, aspectRatio: 2 });
  });
  it.each(['width="0"', 'height="-1"', 'width="NaN"', 'width="12pxjunk"',
    'viewBox="0 0 5 0"', 'viewBox="0 0 5 5 1"', 'viewBox="0,,0,5,5"',
    'viewBox="0 0 1e999 4"'])('rejects invalid size %s', attrs => {
    expect(prepareSvg(icon(path, attrs)).ok).toBe(false);
  });
});

describe('prepareSvg: retained geometry and paint', () => {
  it('reads XML instead of searching for forbidden words', () => {
    const r = accepted('<?xml version="1.0"?><!-- <!DOCTYPE svg> -->' +
      '<s:svg xmlns:s="' + ns + '"><s:title>script &amp; onclick</s:title>' +
      '<s:g fill="wh&#105;te"><s:path id="mask" d="M.1-.2 L5 2z" fill-rule="evenodd"/></s:g></s:svg>');
    expect(r.xml).not.toMatch(/DOCTYPE|onclick|s:svg/);
    expect(r.doc.querySelector('path')?.getAttribute('fill-rule')).toBe('evenodd');
    expect(r.whiteOnly).toBe(true);
    expect(accepted('<svg>' + path + '</svg>').whiteOnly).toBe(true);
  });
  it('keeps a forward clip reference, round strokes and opacity', () => {
    const r = accepted(icon('<g clip-path="url(#frame)" fill="none" stroke="#fff">' +
      '<circle cx="8" cy="8" r="7" stroke-width="2" stroke-linecap="round" opacity=".5"/></g>' +
      '<defs><clipPath id="frame"><rect width="16" height="16"/></clipPath></defs>'));
    expect(r.doc.querySelector('g')?.getAttribute('clip-path')).toBe('url(#frame)');
    expect(r.doc.querySelector('circle')?.getAttribute('stroke-linecap')).toBe('round');
    expect(r.whiteOnly).toBe(true);
  });
  it('keeps local gradient stops but does not classify them as a white mask', () => {
    const r = accepted(icon('<defs><linearGradient id="a"><stop offset="0%" stop-color="#fff"/>' +
      '<stop offset="1" stop-color="red"/></linearGradient></defs><rect width="9" height="9" fill="url(#a)"/>'));
    expect(r.doc.querySelectorAll('stop')).toHaveLength(2);
    expect(r.whiteOnly).toBe(false);
  });
  it('accepts adjacent arc flags and transformations but requires complete arguments', () => {
    const arc = '<path transform="translate(1 2) rotate(45)" d="M0 0A5 5 0 0110 0"/>';
    expect(accepted(icon(arc)).doc.querySelector('path')).not.toBeNull();
    for (const bad of [arc.replace('0110', '0210'), arc.replace('45', '45 2'),
      arc.replace('translate', 'skewX')]) expect(prepareSvg(icon(bad)).ok).toBe(false);
  });
  it('does not treat default black fill on a line as painted content', () => {
    expect(accepted(icon('<line x2="12" stroke="white"/>')).whiteOnly).toBe(true);
  });
  it('keeps a valid local reference and rejects a reference to the wrong type', () => {
    const gradient = '<linearGradient id="x"><stop offset="1"/></linearGradient>';
    expect(accepted(icon(gradient + '<circle r="5" fill="url(&quot;#x&quot;)"/>')).whiteOnly).toBe(false);
    expect(prepareSvg(icon(gradient + '<g clip-path="url(#x)"/>')).ok).toBe(false);
  });
  it('detects implicit black, inheritance, and a single non-white stroke', () => {
    for (const shape of ['<circle r="4"/>', '<g fill="red"><circle r="4"/></g>',
      '<ellipse rx="2" ry="1" fill="none" stroke="#fffffe"/>']) {
      expect(accepted(icon(path + shape)).whiteOnly).toBe(false);
    }
  });
});

describe('prepareSvg: refuse the complete image instead of changing its silhouette', () => {
  it.each(['text', 'mask', 'filter', 'animate', 'animateTransform', 'use', 'image', 'pattern', 'style'])(
    'reports unsupported <%s> beside an otherwise valid path', tag => {
      expect(prepareSvg(icon(path + '<' + tag + '/>'))).toMatchObject({ ok: false });
    });
  it.each([
    '<!DOCTYPE svg>' + icon(), '<?xml-stylesheet href="other.css"?>' + icon(),
    icon('<script/>'), icon('<foreignObject/>'), icon(path, 'onload="x"'),
    icon(path, 'xml:base="elsewhere/"'), icon(path, 'style="fill: red"'),
    icon(path, 'fill="url(https://example.invalid/a)"'), icon(path, 'fill="u&#114;l(other.svg#a)"'),
    icon(path, 'fill="url(#a)"'), icon(path, 'clip-path="url(#a)"'),
    icon(path, 'fill="url(#a)" id="a"'), icon(path, 'xmlns:x="urn:other" x:fill="white"'),
    icon('<g id="a"/><g id="a"/>'), icon(path, 'id="a&quot; b"'),
    icon('<clipPath id="a"><g clip-path="url(#a)">' + path + '</g></clipPath>'),
    icon('<path d="M1 2" fill="white" fill="blue"/>'), icon('<g></svg>'),
    '<svg xmlns="urn:other"/>', '<svg><g xmlns="urn:other"/></svg>',
    '<html/>', icon() + icon(), icon('<path d="M0 0L1"/>'), icon('unexpected'),
    icon('<g xmlns="">' + path + '</g>'), icon('<g fill="url(#missing)"/>'),
    icon('<g transform="rotate(20),"/>'), icon('<g transform="scale(1e500)"/>'),
    icon('<g fill="red" onclick="void(0)"/>'), icon('<g xmlns:q="urn:q" q:href="#q"/>'),
    icon('<rect width="-1" height="2"/>'), icon('<path d="M0 0 L1,2,"/>'),
    icon('<g fill="url(#a) red"/>'), icon('<g stroke="var(--icon)"/>'),
    icon('<g fill="rgb(,,)"/>'), icon('<path d="M0 0" fill="javascript:x"/>'),
  ])('returns no renderable URL for rejected input %#', source => {
    const result = prepareSvg(source);
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty('url');
  });
  it('distinguishes an unsupported drawing from a broken document', () => {
    expect(prepareSvg(icon('<text>name</text>'))).toMatchObject({ ok: false, reason: 'unsupported' });
    expect(prepareSvg('<svg>')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(prepareSvg(icon('<script/>'))).toMatchObject({ ok: false, reason: 'unsafe' });
  });
  it('limits nesting, element count, input bytes and dimensions', () => {
    for (const s of [icon('<g>'.repeat(80) + path + '</g>'.repeat(80)),
      icon('<g/>'.repeat(5000)), icon('<!--' + '가'.repeat(400000) + '-->'),
      icon(path, 'width="99999999"')]) {
      expect(prepareSvg(s)).toMatchObject({ ok: false, reason: 'limit' });
    }
  });
});

// Claude review of #25 (2026-12-12). Expectations come from SVG 1.1:
// `version` and `baseProfile` (§5.1.2), `xml:space` (§10.15, text only) and
// `data-*` (SVG 2 §4.4) do not change painted geometry. Illustrator and other
// editors write them by default, so they must not reject the whole image.
describe('prepareSvg: metadata that does not change the drawing', () => {
  const illustrator = '<svg version="1.1" baseProfile="tiny" id="Layer_1" xmlns="' + ns + '" ' +
    'xml:space="preserve" x="0px" y="0px" viewBox="0 0 24 24" data-name="Layer 1">' +
    '<path data-name="arrow" d="M0 0h24v24H0z" fill="#fff"/></svg>';
  it('accepts the default Illustrator header and keeps the geometry', () => {
    const r = accepted(illustrator);
    expect(r.aspectRatio).toBe(1);
    expect(r.whiteOnly).toBe(true);
    expect(r.doc.querySelector('path')?.getAttribute('d')).toBe('M0 0h24v24H0z');
  });
  it('drops the metadata instead of copying it into the prepared image', () => {
    const r = accepted(illustrator);
    expect(r.xml).not.toMatch(/version=|baseProfile=|xml:space|data-name/);
  });
  it('still rejects names that only look like metadata', () => {
    for (const attrs of ['xml:base="x/"', 'data="1"', 'version="1.1" onload="x"']) {
      expect(prepareSvg(icon(path, attrs)).ok).toBe(false);
    }
  });
});
