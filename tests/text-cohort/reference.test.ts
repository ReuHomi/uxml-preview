// @vitest-environment node
import { describe, expect, it } from 'vitest';

const script = './reference.mjs';
const { editorReference } = await import(script);

describe('text reference', () => {
  const old = { 'inter-en': { faceInfo: { pointSize: 12 }, w: 30 } };
  const next = { 'inter-en': { faceInfo: { pointSize: 16 }, w: 56 } };

  it('keeps both inputs when a new version sorts last', () => {
    const inputs = { '6000.3.25f1': old, '6000.7.0f1': next };
    const { advanced, faceInfo } = editorReference(inputs, [{ id: 'inter' }]);
    expect(advanced).toBe(old);
    expect(faceInfo.inter).toEqual({ pointSize: 12 });
  });

  it('never substitutes another version or a missing face', () => {
    expect(() => editorReference({ '6000.7.0f1': next }, [])).toThrow(/6000.3.25f1/);
    expect(() => editorReference({ '6000.3.25f1': old }, [{ id: 'jua' }])).toThrow(/jua/);
  });
});
