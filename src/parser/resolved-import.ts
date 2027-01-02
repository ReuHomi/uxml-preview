/**
 * What the host's `resolveImport` hook may return, read in one place for stylesheets and templates.
 */

/** The text of a resolved file, with the host's own name for that file. */
export interface ResolvedImport {
  text: string;
  /**
   * Names the file. The core passes it back as `from` for every reference inside the file and
   * reports it as the file's location. It never parses or joins it, so any string works: a path,
   * a URL, a GUID. Give one file the same id every time, in one spelling (`ui/a.uss`, not
   * `ui/../ui/a.uss`): the core compares ids to load an imported file once and to end a cycle.
   */
  id: string;
}

export type ImportResult = string | ResolvedImport | null;

/**
 * How many stylesheets with an id one parse loads through `@import`.
 *
 * URLs written in files are finite, so a plain string result always ends an import cycle. Ids come
 * from the host, and a host that makes a new id for the same file would never end it. Not a Unity
 * limit.
 */
export const IDENTIFIED_IMPORT_LIMIT = 1000;

/**
 * Purpose: one shape for every hook result.
 * Ensures: a string, or an object with an empty id, is named by `url`; any other value is null,
 *          so a host mistake (an async hook, for example) becomes the unresolved warning.
 */
export function readImportResult(
  result: unknown,
  url: string,
): (ResolvedImport & { identified: boolean }) | null {
  if (typeof result === 'string') return { text: result, id: url, identified: false };
  if (typeof result !== 'object' || result === null) return null;
  const { text, id } = result as Partial<ResolvedImport>;
  if (typeof text !== 'string') return null;
  const identified = typeof id === 'string' && id.length > 0;
  return { text, id: identified ? id : url, identified };
}
