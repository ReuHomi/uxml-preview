/**
 * Release names, and what must hold when a Unity release is added.
 *
 * `7000.0` is Unity 7's own version prefix: 7000.0.0b2 on
 * https://unity.com/releases/editor/beta (read 2026-12-24). The label is written
 * here from that page and from Unity's "6000.7 = 6.7" naming, not from the code.
 */
import { describe, expect, it } from 'vitest';

import { USS_PROPERTIES, USS_PROPERTY_SOURCE } from '../../src/style/registry';
import { REFERENCE_RELEASE, releaseLabel, UNITY_RELEASES } from '../../src/unity-version';

describe('Unity releases', () => {
  it.each([['6000.0', '6.0'], ['6000.7', '6.7'], ['7000.0', '7.0']])('calls %s Unity %s', (release, label) => {
    expect(releaseLabel(release)).toBe(label);
  });

  it('lists releases from oldest to newest', () => {
    const order = UNITY_RELEASES.map((release) => {
      const [major, minor] = release.split('.').map(Number);
      return major! * 1000 + minor!;
    });
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('knows the property table of the reference release completely', () => {
    const newest = UNITY_RELEASES.indexOf(REFERENCE_RELEASE);
    const known = USS_PROPERTIES.filter((p) => UNITY_RELEASES.indexOf(p.since) <= newest);
    expect(known.length).toBe(USS_PROPERTY_SOURCE.counts[REFERENCE_RELEASE]);
  });
});
