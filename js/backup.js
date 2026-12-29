// 備份檔的內容、檢查與合併。只有純函式，不碰畫面和資料庫。
//
// 資料的形狀：{ categories, records, budgets, subscriptions, incomes }，每一項都是陣列。

import { SUBSCRIPTION_ID } from './categories.js';
import { formatDate, parseDateKey, toDateKey } from './dates.js';
import { UserError } from './errors.js';
import { isIncome, MAX_AMOUNT, normalize, sortNewestFirst } from './records.js';

const FORMAT = 1;
const DAY = 24 * 60 * 60 * 1000;
export const REMIND_DAYS = 7;

const pad = (n) => String(n).padStart(2, '0');
const clock = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** '記帳備份_20261228_1331.json'，用手機當地時間 */
export function backupFileName(now, extension) {
  return `記帳備份_${toDateKey(now).replaceAll('-', '')}_${clock(now).replace(':', '')}.${extension}`;
}

/** '12 月 28 日 週一 13:31' */
export const formatDateTime = (date, now = new Date()) => `${formatDate(toDateKey(date), toDateKey(now))} ${clock(date)}`;

/** 還原用的 JSON 文字 */
export function toJson(data, now) {
  return JSON.stringify({ app: '記帳', format: FORMAT, exportedAt: now.toISOString(), ...data }, null, 1);
}

/** Excel 看的 CSV 文字。開頭的 BOM 讓 Excel 正確顯示中文 */
export function toCsv({ categories, records, incomes }) {
  const nameOf = new Map(categories.map((c) => [c.id, c.name]));
  const rows = sortNewestFirst([...records, ...incomes]).map((r) =>
    isIncome(r)
      ? [r.date, '收入', '收入', r.amount, r.note]
      : [r.date, '支出', nameOf.get(r.categoryId) ?? '', r.amount, r.note]);
  return '\uFEFF' + [['日期', '類型', '項目', '金額', '備註'], ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

function cell(value) {
  let text = String(value);
  // = + - @ 開頭的文字會被 Excel 當成公式，前面加一個 ' 當作一般文字
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** 首頁的備份提醒：{ text, overdue }。last 是上次備份的時間（毫秒），沒備份過是 null */
export function backupStatus(last, items, now = Date.now()) {
  if (last) {
    const days = Math.floor((now - last) / DAY);
    const overdue = now - last > REMIND_DAYS * DAY;
    return { overdue, text: overdue ? `已經 ${days} 天沒有備份了` : `上次備份：${formatDateTime(new Date(last), new Date(now))}` };
  }
  const first = Math.min(...items.map((r) => r.createdAt));
  return { overdue: now - first > REMIND_DAYS * DAY, text: '還沒有備份過' };
}

// ── 讀取備份檔 ──

const isText = (v) => typeof v === 'string';
const isId = (v) => isText(v) && v !== '';
const isMonth = (v) => isText(v) && Boolean(parseDateKey(`${v}-01`));
const isAmount = (v) => Number.isInteger(v) && v > 0 && v <= MAX_AMOUNT;
const isEntry = (r) => isId(r.id) && Boolean(parseDateKey(r.date)) && isAmount(r.amount) && isText(r.note) && Number.isFinite(r.createdAt);

const CHECKS = {
  categories: (c) => isId(c.id) && isId(c.name) && isText(c.color) && Number.isFinite(c.order),
  records: (r) => isEntry(r) && isId(r.categoryId),
  incomes: (r) => isEntry(r) && isIncome(r),
  budgets: (b) => isMonth(b.month) && (isAmount(b.amount) || isAmount(b.only)),
  subscriptions: (s) =>
    isId(s.id) && isId(s.name) && ['monthly', 'once'].includes(s.type) && isMonth(s.startMonth) &&
    (s.endMonth === null || isMonth(s.endMonth)) && Array.isArray(s.prices) && s.prices.length > 0 &&
    s.prices.every((p) => isMonth(p?.from) && isAmount(p.amount)),
};

/** 檢查備份檔，回傳 { exportedAt, data }；有問題時丟出 UserError，不會還原到一半 */
export function parseBackup(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new UserError('這不是備份檔。請選「記帳備份」開頭、.json 結尾的檔案');
  }
  if (file?.app !== '記帳' || !Number.isInteger(file.format)) {
    throw new UserError('這不是記帳的備份檔');
  }
  if (file.format > FORMAT) throw new UserError('這個備份來自較新的版本，請先更新 APP');

  const damaged = new UserError('備份檔的內容不完整，沒有還原');
  const exportedAt = new Date(file.exportedAt);
  if (Number.isNaN(exportedAt.getTime())) throw damaged;
  const data = {};
  for (const [name, check] of Object.entries(CHECKS)) {
    const list = file[name];
    if (!Array.isArray(list) || !list.every((item) => item && check(item))) throw damaged;
    data[name] = list;
  }
  // 紀錄對應的項目和訂閱都要存在
  const categoryIds = new Set(data.categories.map((c) => c.id));
  const subIds = new Set(data.subscriptions.map((s) => s.id));
  const linked = data.records.every((r) => categoryIds.has(r.categoryId) && (!r.subscriptionId || subIds.has(r.subscriptionId)));
  if (!linked || !categoryIds.has(SUBSCRIPTION_ID)) throw damaged;
  return { exportedAt, data };
}

// ── 合併 ──

const newer = (mine, theirs) => ((theirs.updatedAt ?? 0) > (mine.updatedAt ?? 0) ? theirs : mine);

/** 同一個 key 只留較新的一筆，手機沒有的就加入 */
function mergeBy(key, mine, theirs) {
  const map = new Map(mine.map((item) => [item[key], item]));
  for (const item of theirs) {
    const own = map.get(item[key]);
    map.set(item[key], own ? newer(own, item) : item);
  }
  return [...map.values()];
}

const sameName = (a, b) => normalize(a.name) === normalize(b.name);

/**
 * 把備份併入手機現有的資料。
 * - 紀錄、收入、預算：同一筆只留較新的版本，所以同一個備份合併幾次都不會重複
 * - 項目、訂閱：id 不同但名稱相同（例如重新安裝後又建立一次）視為同一個
 */
export function mergeBackup(mine, theirs) {
  const categoryId = new Map();
  let categories = [...mine.categories];
  let order = Math.max(-1, ...categories.map((c) => c.order));
  for (const c of theirs.categories) {
    const own = categories.find((m) => m.id === c.id);
    const twin = categories.find((m) => m.id !== c.id && sameName(m, c));
    if (own) {
      const pick = twin ? own : newer(own, c);
      categories = categories.map((m) => (m === own ? { ...pick, order: own.order } : m));
    } else if (twin && twin.id !== SUBSCRIPTION_ID) {
      categoryId.set(c.id, twin.id);
    } else {
      categories.push({ ...c, order: ++order });
    }
  }

  const subId = new Map();
  let subscriptions = [...mine.subscriptions];
  for (const s of theirs.subscriptions) {
    const own = subscriptions.find((m) => m.id === s.id);
    const twin = own ? null : mine.subscriptions.find((m) => isSameSubscription(m, s));
    if (own) subscriptions = subscriptions.map((m) => (m === own ? newer(own, s) : m));
    else if (twin) {
      subId.set(s.id, twin.id);
      subscriptions = subscriptions.map((m) => (m.id === twin.id ? joinSubscription(m, s) : m));
    } else subscriptions.push(s);
  }

  const records = theirs.records.map((r) => ({
    ...r,
    categoryId: categoryId.get(r.categoryId) ?? r.categoryId,
    subscriptionId: subId.get(r.subscriptionId) ?? r.subscriptionId ?? null,
  }));
  return {
    categories,
    subscriptions,
    records: mergeBy('id', mine.records, records),
    incomes: mergeBy('id', mine.incomes, theirs.incomes),
    budgets: mergeBy('month', mine.budgets, theirs.budgets),
  };
}

/** 名稱和類型相同，而且期間有重疊 */
function isSameSubscription(a, b) {
  if (!sameName(a, b) || a.type !== b.type) return false;
  if (a.type === 'once') return a.startMonth === b.startMonth;
  return (!b.endMonth || a.startMonth < b.endMonth) && (!a.endMonth || b.startMonth < a.endMonth);
}

/** 合成一筆：從較早的月份開始；同一個月的價格以手機的為準 */
function joinSubscription(mine, theirs) {
  const prices = new Map([...theirs.prices, ...mine.prices].map((p) => [p.from, p]));
  return {
    ...mine,
    startMonth: mine.startMonth < theirs.startMonth ? mine.startMonth : theirs.startMonth,
    prices: [...prices.values()].sort((a, b) => (a.from < b.from ? -1 : 1)),
  };
}
