// 圖示方塊，以及依名稱自動配圖。圖案和關鍵字在 icon-library.js。
// 顏色由外層的 .c-xxx 決定（見 css/style.css）。

import { ICON_LIBRARY } from './icon-library.js';
import { normalize } from './records.js';

const FILL = 'fill="currentColor" fill-opacity=".25"';
const DOT = 'fill="currentColor" stroke="none"';
const byId = new Map(ICON_LIBRARY.map((i) => [i.id, i]));

// 收入專用，不列入自動配圖
const INCOME_ART = `<path {f} d="M18 15.500h12c6 5 10 10.500 10 16.500a8.500 8.500 0 0 1-8.500 8.500h-15A8.500 8.500 0 0 1 8 32c0-6 4-11.500 10-16.500z"/>
  <path d="M18 15.500 14.500 8l5.200 1.800L24 7l4.300 2.800L33.500 8 30 15.500M24 22.500v11M18.500 28h11"/>`;

const LETTER_COLORS = ['amber', 'teal', 'blue', 'pink', 'violet', 'green', 'red'];

/** 沒有圖示時的底色：同一個名稱永遠是同一個顏色 */
const letterColor = (name) =>
  LETTER_COLORS[[...name].reduce((sum, c) => sum + c.codePointAt(0), 0) % LETTER_COLORS.length];

/** 選了某個圖示（null 是用文字）後，項目要存的 { icon, color } */
export const lookFor = (iconId, name) =>
  byId.has(iconId) ? { icon: iconId, color: byId.get(iconId).color } : { icon: null, color: letterColor(name) };

/** 產生一個圖示方塊元素。找不到圖示時顯示名稱的第一個字 */
export function iconTile({ icon, color, name = '' }) {
  const tile = document.createElement('span');
  tile.className = `tile c-${color}`;
  tile.setAttribute('aria-hidden', 'true');
  const art = icon === 'income' ? INCOME_ART : byId.get(icon)?.art;
  if (art) {
    tile.innerHTML = `<svg viewBox="0 0 48 48">${art.replaceAll('{f}', FILL).replaceAll('{d}', DOT)}</svg>`;
  } else {
    tile.innerHTML = '<svg viewBox="0 0 48 48"><text x="24" y="24" dy=".36em" text-anchor="middle"></text></svg>';
    tile.querySelector('text').textContent = [...name.trim()][0] ?? '？';
  }
  return tile;
}

/**
 * 依名稱找圖示。回傳 { best, options }：
 *   best     最符合的圖示 id；對不到是 null
 *   options  可以換的備選，包含 best，最多 limit 個
 * 名稱裡出現的關鍵字越長越優先；一樣長時，取比較後面的（「寵物禮物」是禮物）
 */
export function suggestIcons(name, limit = 7) {
  const text = normalize(name);
  if (!text) return { best: null, options: [] };

  const scored = [];
  const partial = [];
  for (const { id, words } of ICON_LIBRARY) {
    const score = Math.max(...words.map((w) => (text.includes(w) ? w.length * 100 + text.lastIndexOf(w) + w.length : 0)));
    if (score > 0) scored.push({ id, score });
    else if (words.some((w) => w.includes(text))) partial.push(id);
  }
  scored.sort((a, b) => b.score - a.score);

  const best = scored[0]?.id ?? null;
  const base = byId.get(best ?? partial[0]);
  const related = base ? ICON_LIBRARY.filter((i) => i.group === base.group).map((i) => i.id) : [];
  return { best, options: [...new Set([...scored.map((s) => s.id), ...partial, ...related])].slice(0, limit) };
}
