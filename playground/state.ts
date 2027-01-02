/**
 * URL hash codec for the playground.
 *
 * Keeps default `theme: 'runtime'` and empty `states` out of the hash so links
 * stay short, while decoding both legacy (0.1.0–0.9.0) and current payloads.
 */
import type { Theme } from '../src/index';

export interface SharedState {
  uxml: string;
  uss: string;
  files?: Record<string, string>;
  w: number;
  h: number;
  theme?: Theme;
  states?: Record<string, string[]>;
  /** States set for all elements. */
  activeStates?: string[];
}

/**
 * base64 over UTF-8 bytes, not `btoa` directly: `btoa` throws on anything
 * outside Latin-1, and the examples contain Korean text and comments.
 */
export function encodeState(state: SharedState): string {
  const payload: SharedState = {
    uxml: state.uxml,
    uss: state.uss,
    w: state.w,
    h: state.h,
    ...(state.files !== undefined && Object.keys(state.files).length > 0 ? { files: state.files } : {}),
    ...(state.theme !== undefined && state.theme !== 'runtime' ? { theme: state.theme } : {}),
    ...(state.states !== undefined && Object.keys(state.states).length > 0 ? { states: state.states } : {}),
    ...(state.activeStates !== undefined && state.activeStates.length > 0 ? { activeStates: state.activeStates } : {}),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseStates(raw: unknown): Record<string, string[]> | undefined {
  if (raw === undefined || raw === null || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) return undefined;
    if (value.length > 0) out[key] = [...value];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function decodeState(text: string): SharedState | null {
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SharedState>;
    if (typeof parsed.uxml !== 'string' || typeof parsed.uss !== 'string') return null;

    const files = parsed.files;
    const validFiles =
      files !== undefined &&
      files !== null &&
      typeof files === 'object' &&
      !Array.isArray(files) &&
      Object.values(files).every((value) => typeof value === 'string')
        ? files
        : undefined;

    const theme: Theme | undefined =
      parsed.theme === 'editor' || parsed.theme === 'runtime' ? parsed.theme : undefined;
    const states = parseStates(parsed.states);
    const activeStates: unknown = parsed.activeStates;

    return {
      uxml: parsed.uxml,
      uss: parsed.uss,
      ...(validFiles === undefined ? {} : { files: validFiles }),
      w: Number(parsed.w) || 1280,
      h: Number(parsed.h) || 720,
      ...(theme === undefined ? {} : { theme }),
      ...(states === undefined ? {} : { states }),
      ...(Array.isArray(activeStates) && activeStates.length > 0 && activeStates.every((s) => typeof s === 'string')
        ? { activeStates }
        : {}),
    };
  } catch {
    return null;
  }
}
