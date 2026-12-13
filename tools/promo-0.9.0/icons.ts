/**
 * Purpose:      the SVG icons the promo types in. White-only line icons, so the core tints them
 *               (prepareSvg reports whiteOnly). Each goes through prepareSvg as a host would.
 */
import type { ResolveAsset } from '../../src/index';
import { prepareSvg } from '../../src/svg';

const icon = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
const ICONS: Record<string, string> = {
  'sliders.svg': icon('<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2" fill="#ffffff"/><circle cx="15" cy="12" r="2" fill="#ffffff"/><circle cx="7" cy="18" r="2" fill="#ffffff"/>'),
  'monitor.svg': icon('<rect x="3" y="4" width="18" height="12" rx="2"/><line x1="8" y1="20" x2="16" y2="20"/><line x1="12" y1="16" x2="12" y2="20"/>'),
  'speaker.svg': icon('<polygon points="4,9 8,9 13,5 13,19 8,15 4,15"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>'),
  'gamepad.svg': icon('<rect x="2" y="7" width="20" height="11" rx="5"/><line x1="7" y1="10.5" x2="7" y2="14.5"/><line x1="5" y1="12.5" x2="9" y2="12.5"/><circle cx="16" cy="11" r="1" fill="#ffffff"/><circle cx="18" cy="14" r="1" fill="#ffffff"/>'),
  'user.svg': icon('<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
};

export const resolveAsset: ResolveAsset = (path) => {
  const file = path.split('/').pop() ?? '';
  const source = ICONS[file];
  return source === undefined ? null : prepareSvg(source);
};
/** Fails loudly in the capture log if an icon is refused or not white-only. */
export function checkIcons(): string[] {
  return Object.entries(ICONS).flatMap(([name, src]) => {
    const r = prepareSvg(src);
    return r.ok ? (r.whiteOnly ? [] : [`${name}: not whiteOnly`]) : [`${name}: ${r.reason} ${r.detail}`];
  });
}
