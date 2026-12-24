import { rawAttribute } from '../model/attributes';
import type { ElementNode, Warning } from '../model/types';
import type { Theme } from '../controls/theme';
import type { ComputedStyle } from '../style/resolve';

/**
 * Purpose:      say where Unity would draw an element's own text differently from
 *               this preview: rich text tags, and scripts its default font lacks.
 * Deps/Effects: appends to `warnings`.
 */
export function noticeTextDifferences(
  node: ElementNode, text: string, style: ComputedStyle, theme: Theme, warnings: Warning[],
): void {
  // USS: rich text is enabled by default (tests/layout/unity/<version>/probe-editor/rich-text.json).
  const richText = rawAttribute(node, 'enable-rich-text') ?? '';
  // Unity Manual 6000.3, Supported rich text tags: exact names, with optional tag arguments.
  const richTextTag = /<\/?(?:a|align|allcaps|alpha|b|br|color|cspace|font|font-weight|gradient|i|indent|line-height|line-indent|lowercase|margin|mark|mspace|nobr|noparse|pos|s|size|smallcaps|space|sprite|style|sub|sup|u|uppercase|voffset|width|link)(?:[=\s][^<>]*)?>/i;
  if (richText.trim().toLowerCase() !== 'false' && richTextTag.test(text)) {
    warnings.push({
      kind: 'unsupported-property', reason: 'not-rendered', node: node.id,
      message: 'Unity interprets rich text tags here (enable-rich-text is on by default), while this preview draws them as plain characters, so size and position can differ. Use enable-rich-text="false" only if you want literal tags.',
      subject: { kind: 'property', property: 'enable-rich-text', value: richText, affectsLayout: true },
    });
  }

  if (!style.has('-unity-font-definition') && !style.has('-unity-font')) {
    const first = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/u.exec(text);
    if (first !== null) {
      const code = first[0].codePointAt(0)!;
      const missingGlyphs = code >= 0x3040 && code <= 0x30ff ? 'kana'
        : (code >= 0x3400 && code <= 0x4dbf) || (code >= 0x4e00 && code <= 0x9fff) ? 'han' : 'hangul';
      const script = { hangul: 'Hangul', han: 'Han (CJK ideographs)', kana: 'Kana' }[missingGlyphs];
      // The runtime fallback metrics are from a Windows panel, not a host font guarantee.
      // Hangul height: both panels (results.json inter-ko); Han/Kana: editor only (docs/design/0.7.0-cjk-text.md result 3).
      warnings.push({
        kind: 'unsupported-property', reason: 'font-fallback', node: node.id,
        message: `The ${theme === 'runtime' ? 'runtime default font (Arial SDF)' : 'editor default font (Inter-Regular SDF)'} has no glyphs for ${script}; Unity draws it with a fallback font whose height can differ (measured 1–4px taller).` +
          (missingGlyphs === 'hangul' ? '' : " Unity's box width was measured 6–87px narrower than this preview's (10–32px font sizes); this preview's width depends on the device's fallback font." +
            (theme === 'runtime' ? ' These figures were measured in the editor panel; the runtime panel has not been measured for them.' : '')),
        subject: { kind: 'property', property: '-unity-font-definition', value: '', affectsLayout: true, missingGlyphs },
      });
    }
  }
}
