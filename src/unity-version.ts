/**
 * The Unity releases this library makes statements about.
 *
 * A release is written the way Unity writes it in a version string:
 * `6000.7` for 6.7 and `7000.0` for 7.0.
 *
 * To add a release:
 *   1. Add it to `UNITY_RELEASES`, oldest first. The type checker then points at
 *      every table that needs a value for it.
 *   2. Fill `USS_PROPERTY_SOURCE` and the new rows in `style/registry.ts` from
 *      Unity's reference page of that release. Do not copy the previous column.
 *   3. Move `REFERENCE_RELEASE` only after the golden set has been measured on
 *      that release. Reading the manual is not enough.
 *
 * Messages that say "6.7" next to a measured or read fact name the release where
 * the fact was found. They stay as they are when the reference moves.
 */
export const UNITY_RELEASES = ['6000.0', '6000.3', '6000.6', '6000.7'] as const;

export type UnityRelease = (typeof UNITY_RELEASES)[number];

/**
 * The release this preview targets, and the one its property messages name.
 * Theme values keep the version they were measured on (`controls/theme.ts`).
 */
export const REFERENCE_RELEASE = '6000.7' satisfies UnityRelease;

/** The name people use for a release: `6000.7` is 6.7 and `7000.0` is 7.0. */
export function releaseLabel(release: string): string {
  const [major, minor] = release.split('.');
  return `${major!.replace(/000$/, '')}.${minor}`;
}
