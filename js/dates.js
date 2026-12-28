// 日期工具。所有日期都用「手機當地時間」，格式為 YYYY-MM-DD 的文字。
// 不使用 toISOString()，因為它是 UTC，台灣早上 8 點前會變成前一天。

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

const pad = (n) => String(n).padStart(2, '0');

/** Date 物件 → 'YYYY-MM-DD'（當地時間） */
export function toDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 今天的 'YYYY-MM-DD' */
export function todayKey(now = new Date()) {
  return toDateKey(now);
}

/** 'YYYY-MM-DD' → 當地時間的 Date。格式或日期不存在時回傳 null */
export function parseDateKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? '');
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return toDateKey(date) === key ? date : null;
}

/** 前後移動幾天，會自動處理跨月、跨年 */
export function addDays(key, days) {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

/** 今天／昨天／明天／預定；其他日期回傳空字串 */
export function relativeLabel(key, today = todayKey()) {
  if (key === today) return '今天';
  if (key === addDays(today, -1)) return '昨天';
  if (key === addDays(today, 1)) return '明天・預定';
  if (key > today) return '預定';
  return '';
}

/** '12 月 21 日 週一'；不是今年時加上年份 */
export function formatDate(key, today = todayKey()) {
  const date = parseDateKey(key);
  const year = key.slice(0, 4) === today.slice(0, 4) ? '' : `${date.getFullYear()} 年 `;
  return `${year}${date.getMonth() + 1} 月 ${date.getDate()} 日 週${WEEKDAYS[date.getDay()]}`;
}

// ── 月份，格式為 'YYYY-MM' ──

/** '2026-12-21' → '2026-12' */
export const monthOf = (dateKey) => dateKey.slice(0, 7);

export function addMonths(month, count) {
  const date = parseDateKey(`${month}-01`);
  date.setMonth(date.getMonth() + count);
  return monthOf(toDateKey(date));
}

export function daysInMonth(month) {
  return Number(addDays(`${addMonths(month, 1)}-01`, -1).slice(8));
}

/** '12 月'；不是今年時加上年份 */
export function formatMonth(month, today = todayKey()) {
  const [year, m] = month.split('-').map(Number);
  return `${year === Number(today.slice(0, 4)) ? '' : `${year} 年 `}${m} 月`;
}

/** 月曆格子：前面用 null 補到星期日開始，後面接每一天的日期 */
export function monthGrid(month) {
  const blanks = parseDateKey(`${month}-01`).getDay();
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${pad(i + 1)}`);
  return [...Array(blanks).fill(null), ...days];
}
