// 紀錄的計算與檢查。這裡只有純函式，不碰畫面和資料庫，方便測試。

import { INCOME } from './categories.js';
import { parseDateKey } from './dates.js';

export const MAX_AMOUNT = 9_999_999;
export const MAX_NOTE_LENGTH = 100;

/** 檢查輸入，回傳錯誤訊息；沒問題時回傳空字串 */
export function validateRecord({ date, amount, categoryId }) {
  if (!categoryId) return '請選擇項目';
  if (!Number.isInteger(amount) || amount <= 0) return '請輸入金額';
  if (amount > MAX_AMOUNT) return '金額太大了';
  if (!parseDateKey(date)) return '請選擇日期';
  return '';
}

/** 金額鍵盤：按下一個鍵後的新金額文字 */
export function pressKey(text, key) {
  if (key === 'back') return text.slice(0, -1);
  const next = (text + key).replace(/^0+/, '');
  return Number(next) > MAX_AMOUNT ? text : next;
}

/** 1234567 → '1,234,567' */
export function formatAmount(amount) {
  return String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 行事曆格子用的短金額：123456 → '12.3萬'。limit 以上才縮短 */
export function compactAmount(amount, limit = 100_000) {
  if (amount < limit) return formatAmount(amount);
  return `${Math.floor(amount / 1000) / 10}萬`;
}

export function sumAmount(records) {
  return records.reduce((sum, r) => sum + r.amount, 0);
}

export const isIncome = (r) => r.categoryId === INCOME.id;

/** 支出和收入分開加總：{ expense, income } */
export function totals(items) {
  return {
    expense: sumAmount(items.filter((r) => !isIncome(r))),
    income: sumAmount(items.filter(isIncome)),
  };
}

/** 新的在前：先比日期，再比建立時間 */
export function sortNewestFirst(records) {
  return [...records].sort((a, b) =>
    a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1
  );
}

/** 依日期分組：[{ date, records }]，新的日期在前 */
export function groupByDate(records) {
  const groups = [];
  for (const record of sortNewestFirst(records)) {
    const last = groups.at(-1);
    if (last?.date === record.date) last.records.push(record);
    else groups.push({ date: record.date, records: [record] });
  }
  return groups;
}

// 全形、半形、大小寫視為相同
export const normalize = (text) => text.normalize('NFKC').toLowerCase().trim();

/** 搜尋備註；用空白分開多個關鍵字時，每個都要符合 */
export function searchByNote(records, query) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return records;
  return records.filter((r) => {
    const note = normalize(r.note);
    return words.every((w) => note.includes(w));
  });
}

/** 同一個項目最近用過的備註，不重複，最近輸入的在前 */
export function recentNotes(records, categoryId, limit = 6) {
  const notes = records
    .filter((r) => r.categoryId === categoryId && r.note)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((r) => r.note);
  return [...new Set(notes)].slice(0, limit);
}
