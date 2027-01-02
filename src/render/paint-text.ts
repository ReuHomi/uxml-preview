/**
 * Drawing a text so that its lines land where the layout measured them.
 *
 * CSS and Unity place glyphs, spaces and line breaks differently. Everything
 * here makes up for such a difference in the DOM, with the evidence next to it.
 * None of it changes a box.
 */

import type { Theme } from '../controls/theme';
import type { ComputedStyle } from '../style/resolve';
import type { toCss } from './css-map';
import { CJK_BREAK, EDITOR_DEFAULT_FACE_INFO, fontList, hostFontFace, lineAdvance, runtimeFace } from './measure';
import type { ResolvedFont } from './fonts';
import type { FaceInfo } from './measure';
import { parseLength } from './values';

/**
 * A leading below this is the rounding residue of two sums that should cancel, not a property of a
 * font: the editor default font gives 0.00001 px from 18 px up. Chrome places boxes in 1/64 px steps.
 * At 18 px the two places below rounded to different sides of the old limit (0.00001), so the spans
 * went into the flex box itself: the text did not wrap and lost its spaces.
 */
const MIN_LEADING_PX = 1 / 64;

function isStandard(style: ComputedStyle): boolean {
  return style.get('-unity-text-generator')?.value === 'standard';
}

export interface TextPaintOptions {
  document: Document;
  theme?: Theme;
  fonts?: ReadonlyMap<ComputedStyle, ResolvedFont>;
}

/** Deps/Effects: the returned function appends to the element it is given. */
export function createTextPainter(options: TextPaintOptions) {
  /** The metrics a text is placed with: the font asset's own, the host font's, or the theme default's. */
  function faceOf(text: string, style: ComputedStyle): FaceInfo {
    const font = options.fonts?.get(style);
    if (font === undefined) return options.theme === 'editor' ? EDITOR_DEFAULT_FACE_INFO : runtimeFace(text);
    return font.faceInfo ?? hostFontFace(options.document, font.family, style.get('-unity-font-style')?.value);
  }

  // CSS adds letter spacing after spaces and the final character too. Keep
  // inline runs so wrapping still belongs to the browser, and cancel only the
  // gaps Unity's text measurer excludes (advanced is the editor default).
  function appendSpacedText(host: HTMLElement, text: string, style: ComputedStyle): void {
    const spacing = parseLength(style.get('letter-spacing')?.value ?? '').length;
    if (spacing?.kind !== 'px' || spacing.value === 0) {
      host.textContent = text;
      return;
    }
    const standard = isStandard(style);
    const characters = [...text];
    const last = characters.pop();
    for (const run of characters.join('').match(/ +|[^ ]+/g) ?? []) {
      const span = options.document.createElement('span');
      span.textContent = run;
      if (!standard && run[0] === ' ') span.style.letterSpacing = '0px';
      host.appendChild(span);
    }
    if (last !== undefined) {
      const span = options.document.createElement('span');
      span.textContent = last;
      span.style.letterSpacing = '0px';
      host.appendChild(span);
    }
  }

  function appendText(host: HTMLElement, text: string, style: ComputedStyle, fontPx: number): void {
    // Measured: tests/text-cohort/unity-runtime/; bundle A plan §29 — match measured glyph widths.
    host.style.fontKerning = isStandard(style) ? 'none' : 'normal';
    const face = faceOf(text, style);
    const leading = isStandard(style)
      ? fontPx * ((face.lineHeight ?? face.ascentLine - face.descentLine) - (face.ascentLine - face.descentLine)) / face.pointSize : 0;
    if (Math.abs(leading) >= MIN_LEADING_PX) {
      // Relative offsets move the glyphs, while the containing line boxes retain the advance.
      // The last character is apart only when it must lose the letter spacing (see appendSpacedText).
      const spacing = parseLength(style.get('letter-spacing')?.value ?? '').length;
      const characters = [...text];
      const last = spacing?.kind === 'px' && spacing.value !== 0 ? characters.pop() : undefined;
      for (const [index, run] of [characters.join(''), last].entries()) {
        if (!run) continue;
        const span = options.document.createElement('span');
        span.textContent = run;
        span.style.position = 'relative';
        span.style.top = `${-leading / 2}px`;
        // Standard places single glyphs. Without this, a browser joins "fi" inside one run.
        span.style.fontVariantLigatures = 'none';
        if (index === 1) span.style.letterSpacing = '0px';
        host.appendChild(span);
      }
    } else appendSpacedText(host, text, style);
    if (options.theme !== 'runtime' || !CJK_BREAK.test(text)) return;
    // Unity probe-panel/kinsoku.json: runtime allows breaks on either side of
    // CJK punctuation. Explicit opportunities bypass browser kinsoku; keep-all
    // preserves the measurer's space-only breaks within Hangul and Latin.
    // These are painter-only CSS/DOM choices, not supported USS properties.
    host.style.wordBreak = 'keep-all';
    const insertBreaks = (parent: Node): void => {
      for (const child of Array.from(parent.childNodes)) {
        if (child.nodeType !== 3) {
          insertBreaks(child);
          continue;
        }
        const pieces = (child.textContent ?? '').split(CJK_BREAK);
        if (pieces.length === 1) continue;
        const fragment = options.document.createDocumentFragment();
        pieces.forEach((piece, index) => {
          if (index > 0) fragment.appendChild(options.document.createElement('wbr'));
          fragment.appendChild(options.document.createTextNode(piece));
        });
        parent.replaceChild(fragment, child);
      }
    };
    insertBreaks(host);
  }

  /**
   * Purpose:      paint measured line advances without CSS's extra leading.
   * Deps/Effects: appends DOM text; reads the same font FaceInfo as layout.
   */
  return function paintText(el: HTMLElement, text: string, style: ComputedStyle,
    css: ReturnType<typeof toCss>, fs: number, innerInput = false): void {
    // Laid out as a measured leaf, so it has no painted children and can use
    // flex for the vertical half of -unity-text-align.
    el.style.setProperty('display', css.declarations['display'] ?? 'flex');
    if (css.declarations['align-items'] === undefined) {
      el.style.setProperty('align-items', 'flex-start');
    }
    if (css.declarations['justify-content'] === undefined) {
      el.style.setProperty('justify-content', 'flex-start');
    }
    const font = options.fonts?.get(style);
    // Unity line advances: bundle A §29/31. CSS centres glyphs in its line
    // box; remove that leading so line zero begins at the measured content top.
    const face = faceOf(text, style);
    const glyphHeight = fs * (face.ascentLine - face.descentLine) / face.pointSize;
    const whiteSpace = style.get('white-space')?.value || 'normal';
    // A single line has no interline leading. An extra shrinkable flex child
    // would also move the start of a centered, overflowing Button to the right.
    const singleLine = (whiteSpace === 'nowrap' || whiteSpace === 'pre') && !text.includes('\n');
    const advance = singleLine && font === undefined ? glyphHeight
      : fs * lineAdvance(face) / face.pointSize;
    el.style.fontFamily = fontList(font?.family, face);
    el.style.lineHeight = `${advance}px`;
    el.style.fontKerning = isStandard(style) ? 'none' : 'normal';
    // Measured: r1w-wrap / r1w-wrap2, bundle A plan §33: oversized
    // words break between characters, matching createDefaultMeasureText.
    if (whiteSpace === 'normal' || whiteSpace === 'pre-wrap') el.style.overflowWrap = 'anywhere';
    const preserveSpaces = isStandard(style) && !innerInput &&
      (whiteSpace === 'normal' || whiteSpace === 'nowrap');
    if (preserveSpaces) {
      // Measured: r15-label-spaces, spaces.json keep runs/leading spaces.
      // Measured: r8-trail (both versions, both themes): Standard drops a Label's trailing spaces.
      // Unity tab rendering is unmeasured (docs/backlog.md); a tab is painted as the canvas measures it, as a space.
      text = text.replace(/\t/g, ' ');
      text = text.split('\n').map((paragraph) => paragraph.trimEnd()).join('\n');
      el.style.whiteSpace = whiteSpace === 'nowrap' ? 'pre' : 'pre-wrap';
    }
    const leading = advance - glyphHeight;
    const ellipsis = style.get('overflow')?.value === 'hidden' && style.get('text-overflow')?.value === 'ellipsis';
    const letterSpacing = parseLength(style.get('letter-spacing')?.value ?? '').length;
    if (!text.includes('\n') && Math.abs(leading) < MIN_LEADING_PX && !ellipsis &&
        !(letterSpacing?.kind === 'px' && letterSpacing.value !== 0) &&
        !(options.theme === 'runtime' && CJK_BREAK.test(text))) {
      appendText(el, text, style, fs);
      return;
    }
    const content = options.document.createElement('div');
    content.style.minWidth = '0';
    if (Math.abs(leading) >= MIN_LEADING_PX) {
      content.style.marginBottom = `${-leading}px`;
    }
    if (ellipsis) {
      content.style.width = '100%';
      content.style.overflow = 'hidden';
      content.style.textOverflow = 'ellipsis';
      content.style.whiteSpace = preserveSpaces ? 'pre' : 'nowrap';
    }
    if (options.theme === 'runtime' && CJK_BREAK.test(text)) content.style.wordBreak = 'keep-all';
    const gap = parseLength(style.get('-unity-paragraph-spacing')?.value ?? '').length;
    if (text.includes('\n')) {
      content.style.width = '100%';
      text.split('\n').forEach((paragraph, index, paragraphs) => {
        const run = options.document.createElement('span');
        appendText(run, paragraph, style, fs);
        content.append(...Array.from(run.childNodes));
        if (paragraph === '' && index === paragraphs.length - 1) content.appendChild(options.document.createElement('br'));
        if (index < paragraphs.length - 1) {
          const br = options.document.createElement('br');
          content.appendChild(br);
          const separator = options.document.createElement('span');
          separator.textContent = '\n';
          separator.style.display = 'none';
          content.appendChild(separator);
          if (gap?.kind === 'px' && gap.value !== 0) {
            const space = options.document.createElement('div');
            space.style.height = `${gap.value * fs / 100}px`;
            content.appendChild(space);
          }
        }
      });
    } else {
      appendText(content, text, style, fs);
    }
    el.appendChild(content);
  };
}
