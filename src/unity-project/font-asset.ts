/**
 * The reader of Unity Text Core font assets. Pure: it imports no Node API, because the main entry
 * (src/index.ts) exports it to browsers.
 */

import type { FaceInfo } from '../render/measure';

// ---------------------------------------------------------------------------
// Font asset reader (0.8.0). Fixtures: tests/unity-project/font-assets/. Pinned tests:
// tests/unity-project/font-asset-*.test.ts.

/** The header that identifies a font asset format. */
export interface FontAssetFormat {
  /** `fileID` of the `m_Script` line. */
  scriptFileId: number;
  /** `guid` of the `m_Script` line. */
  scriptGuid: string;
  /** Value of the `m_Version` line, as written (for example `1.1.0`). */
  version: string;
}

export interface KnownFontAssetFormat extends FontAssetFormat {
  /** Unity versions whose fixtures prove this row. */
  measuredOn: readonly string[];
}

export interface FontAssetRead {
  format: FontAssetFormat;
  /** `m_SourceFontFileGUID` of the candidate document (rule C8). */
  sourceFontGuid: string | null;
  /** Same shape as the `faceInfo` that `resolveFont` returns. All four values are present (rules C5-C7). */
  faceInfo: FaceInfo;
}

export interface FontAssetNotRead {
  unrecognized: 'not-a-font-asset' | 'unknown-format' | 'malformed';
  /** The `m_Script` and `m_Version` values of the candidate document, else of the first MonoBehaviour document (rule C3). */
  seen: { script?: string; version?: string };
}

export type FontAssetResult = FontAssetRead | FontAssetNotRead;

/**
 * Font asset formats that a fixture proves. A row is added only with a fixture
 * measured on that Unity version (tests/unity-project/font-assets/README.md).
 * The TextMeshPro asset (`TMP_FontAsset`) has the same m_Version and a different
 * m_Script, so it is not a row.
 */
export const KNOWN_FONT_ASSET_FORMATS: readonly KnownFontAssetFormat[] = [
  {
    scriptFileId: 19001,
    scriptGuid: '0000000000000000e000000000000000',
    version: '1.1.0',
    measuredOn: ['6000.0.40f1', '6000.3.25f1'],
  },
  {
    scriptFileId: 19001,
    scriptGuid: '0000000000000000e000000000000000',
    version: '1.2.0',
    measuredOn: ['6000.7.0f1'],
  },
];

const SCRIPT = /^\{fileID: (0|[1-9]\d*), guid: ([0-9a-f]{32}), type: (-?\d+)\}(?![\s\S])/;
const NUMBER = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?(?![\s\S])/;

function fields(lines: readonly string[], indent: number): Map<string, string> {
  const pattern = new RegExp(`^ {${indent}}([^\\s:]+):(?: ([^\\n]*))?(?![\\s\\S])`);
  const values = new Map<string, string>();
  for (const line of lines) {
    const match = pattern.exec(line);
    if (match && !values.has(match[1]!)) values.set(match[1]!, match[2] ?? '');
  }
  return values;
}

function faceInfoBlock(lines: readonly string[]): readonly string[] | null {
  const start = lines.findIndex(line => /^ {2}m_FaceInfo:(?: |$)/.test(line));
  if (start < 0 || lines[start] !== '  m_FaceInfo:') return null;
  let end = start + 1;
  while (end < lines.length && lines[end]!.startsWith('    ')) end++;
  return lines.slice(start + 1, end);
}

/**
 * Purpose: implement the C1-C9 contract on readFontAsset below, for a given format table.
 */
export function readFontAssetText(text: string, formats: readonly KnownFontAssetFormat[]): FontAssetResult {
  const documents: string[][] = [];
  let document: string[] | undefined;
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    if (line.startsWith('--- ')) {
      document = line.startsWith('--- !u!114 ') ? [] : undefined;
      if (document) documents.push(document);
    } else {
      document?.push(line);
    }
  }

  let candidate: readonly string[] | undefined;
  let rows: readonly KnownFontAssetFormat[] = [];
  let values = fields(documents[0] ?? [], 2);
  for (const doc of documents) {
    const docValues = fields(doc, 2);
    const script = SCRIPT.exec(docValues.get('m_Script') ?? '');
    if (!script) continue;
    rows = formats.filter(row => row.scriptFileId === Number(script[1]) && row.scriptGuid === script[2]);
    if (rows.length === 0) continue;
    candidate = doc;
    values = docValues;
    break;
  }

  const seen: FontAssetNotRead['seen'] = {};
  if (values.has('m_Script')) seen.script = values.get('m_Script')!;
  if (values.has('m_Version')) seen.version = values.get('m_Version')!;
  if (!candidate) return { unrecognized: 'not-a-font-asset', seen };
  const format = rows.find(row => row.version === values.get('m_Version'));
  if (!format) return { unrecognized: 'unknown-format', seen };

  const block = faceInfoBlock(candidate);
  if (block === null) return { unrecognized: 'malformed', seen };
  const faceValues = fields(block, 4);
  const numbers: number[] = [];
  for (const key of ['m_PointSize', 'm_AscentLine', 'm_DescentLine', 'm_LineHeight']) {
    const value = faceValues.get(key);
    if (value === undefined || !NUMBER.test(value)) return { unrecognized: 'malformed', seen };
    const number = Math.fround(Number(value));
    if (!Number.isFinite(number)) return { unrecognized: 'malformed', seen };
    numbers.push(number);
  }
  const sourceFontGuid = values.get('m_SourceFontFileGUID') || null;
  if (sourceFontGuid !== null && !/^[0-9a-fA-F]{32}(?![\s\S])/.test(sourceFontGuid)) {
    return { unrecognized: 'malformed', seen };
  }
  return {
    format: { scriptFileId: format.scriptFileId, scriptGuid: format.scriptGuid, version: format.version },
    sourceFontGuid,
    faceInfo: { pointSize: numbers[0]!, ascentLine: numbers[1]!, descentLine: numbers[2]!, lineHeight: numbers[3]! },
  };
}

/**
 * Purpose:      read the faceInfo of a Unity Text Core font asset (.asset YAML text)
 *               so a host can answer `resolveFont` without Unity.
 * Deps/Effects: none. Pure: takes the file text, reads no files.
 * Ensures:      one result for one input, by the rules below. Lines end at LF; a CR
 *               before the LF is not part of the line. A document starts at a line
 *               that begins with `--- `; a MonoBehaviour document is one whose start
 *               line begins with `--- !u!114 `. A field of a document is a line that
 *               begins with two spaces and `key:`; a direct field of m_FaceInfo is a
 *               line that begins with four spaces (not five) and `key:`, after the
 *               `  m_FaceInfo:` line and before the next line indented less than four
 *               spaces. If a key occurs twice, the first line counts.
 *               A field line is `key: value` (one space after the colon), or exactly
 *               `key:` for an empty value; `key:value` is not a field. The m_FaceInfo
 *               block starts only at the exact line `  m_FaceInfo:`; a line with a
 *               trailing space is not the block start. U+2028, U+2029 and a CR that
 *               is not before an LF are characters of the value, not line ends.
 *
 * C1 Candidate. The font asset document is the first MonoBehaviour document, in file
 *    order, whose m_Script equals a row of KNOWN_FONT_ASSET_FORMATS: scriptFileId and
 *    scriptGuid together. The m_Script value is compared by the pattern
 *    `{fileID: <integer>, guid: <32 lowercase hex>, type: <integer>}`; any other value
 *    equals no row. fileID is an integer without a sign and without leading zeros;
 *    "+19001" and "019001" equal no row. No other document is a candidate, and the reader does not look
 *    for a second candidate. No candidate: 'not-a-font-asset'.
 * C2 Version. If the candidate's m_Version is not the version of a row with the same
 *    scriptFileId and scriptGuid, or the candidate has no m_Version line: 'unknown-format'.
 * C3 seen. From the candidate document; with no candidate, from the first MonoBehaviour
 *    document; with no MonoBehaviour document, `{}`. `script` and `version` are present
 *    only when their line is in that document. A missing line is a missing key, never ''.
 * C4 Values. A value is the text after `key: ` to the end of the line (a line that is
 *    exactly `key:` has the value ''). It is not trimmed, and YAML comments and quotes
 *    are not interpreted. The table lookup and `seen` use this text exactly.
 * C5 Required fields (format 1.1.0). m_PointSize, m_AscentLine, m_DescentLine and
 *    m_LineHeight are direct fields of m_FaceInfo and all four are required. A missing
 *    field, or a missing m_FaceInfo block: 'malformed'.
 * C6 Only direct fields of m_FaceInfo are read. A field of a nested mapping is not.
 * C7 Numbers. A value must match `^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$` in full;
 *    otherwise 'malformed'. Each of the four values is Math.fround(Number(value)); a
 *    result that is not finite is 'malformed'.
 * C8 sourceFontGuid. Only from the candidate's m_SourceFontFileGUID line. No line, or
 *    the value '': null. A value that is not 32 hexadecimal characters: 'malformed'.
 * C9 Shapes. A FontAssetRead has exactly the keys format, sourceFontGuid, faceInfo (no
 *    unrecognized, no seen). A FontAssetNotRead has exactly the keys unrecognized and
 *    seen (no format, sourceFontGuid or faceInfo).
 *
 * Unmeasured (docs/backlog.md): two candidate documents in one file, an empty
 * m_SourceFontFileGUID, a missing m_LineHeight. These rules fix one result for them;
 * Unity has not been shown to write such files.
 *
 * The implementation is from PR #21.
 */
export function readFontAsset(text: string): FontAssetResult {
  return readFontAssetText(text, KNOWN_FONT_ASSET_FORMATS);
}
