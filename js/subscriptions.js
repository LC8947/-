// 訂閱費清單的規則。只有純函式，不碰畫面和資料庫。
//
// 一筆訂閱：{ id, name, type, startMonth, endMonth, prices, createdFrom, createdAt, updatedAt }
//   type        'monthly' 每月｜'once' 單次
//   startMonth  從哪個月開始算
//   endMonth    取消的月份，從這個月起不算；沒取消是 null
//   prices      [{ from: 'YYYY-MM', amount }]，改價只影響之後的月份
//   createdFrom 由哪一筆紀錄建立的；從清單新增的是 null
//
// 新月份不需要「複製」清單：每月訂閱只要沒取消，就會自動算進之後的月份。

import { monthOf } from './dates.js';
import { normalize } from './records.js';

export function createSubscription({ id, name, amount, type, month, createdFrom = null, now }) {
  return {
    id, name, type, startMonth: month, endMonth: null,
    prices: [{ from: month, amount }], createdFrom, createdAt: now, updatedAt: now,
  };
}

/** 這個月要不要算這筆訂閱 */
export function isActive(sub, month) {
  if (sub.endMonth && month >= sub.endMonth) return false;
  return sub.type === 'once' ? month === sub.startMonth : month >= sub.startMonth;
}

export function priceIn(sub, month) {
  return (sub.prices.filter((p) => p.from <= month).at(-1) ?? sub.prices[0]).amount;
}

/** 從某個月起改價，之前的月份不變 */
export function setPrice(sub, month, amount) {
  return { ...sub, prices: [...sub.prices.filter((p) => p.from < month), { from: month, amount }] };
}

/** 取消訂閱：從這個月起立刻不算，之前的月份不變 */
export function cancelSubscription(sub, month) {
  return { ...sub, endMonth: sub.endMonth && sub.endMonth < month ? sub.endMonth : month };
}

/** 某個月的訂閱費明細。已經記帳的以實付金額為準，還沒記的用清單金額 */
export function subscriptionLines(subs, records, month) {
  const paid = new Map(
    records.filter((r) => r.subscriptionId && monthOf(r.date) === month).map((r) => [r.subscriptionId, r])
  );
  return subs
    .filter((s) => isActive(s, month))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((sub) => {
      const record = paid.get(sub.id) ?? null;
      return { sub, record, amount: record?.amount ?? priceIn(sub, month) };
    });
}

export function subscriptionTotal(subs, records, month) {
  return subscriptionLines(subs, records, month).reduce((sum, line) => sum + line.amount, 0);
}

const sameName = (a, b) => normalize(a) === normalize(b);

/** 用名稱找出這個月可以對應的訂閱。補記更早的月份也算對得上 */
export function findSubscription(subs, name, month) {
  return subs.find((s) => {
    if (!sameName(s.name, name)) return false;
    if (s.endMonth && month >= s.endMonth) return false;
    return s.type === 'monthly' || s.startMonth === month;
  });
}

/**
 * 儲存「訂閱費」紀錄時，決定它連到清單裡的哪一筆，沒有就新增一筆。
 * 回傳 { subscription, changed }，或 { error }
 */
export function linkSubscription({ subs, records, record, old, type, newId, now }) {
  const month = monthOf(record.date);
  if (!record.note) return { error: '請輸入訂閱的名稱' };

  const previous = old?.subscriptionId ? subs.find((s) => s.id === old.subscriptionId) : null;
  // 清單改名後，舊紀錄的備註還是舊名稱；只要備註沒動，就維持原本的對應
  const keep = previous && (record.note === old.note || sameName(previous.name, record.note));
  const sub = keep ? previous : findSubscription(subs, record.note, month);

  if (!sub) {
    const created = createSubscription({
      id: newId, name: record.note, amount: record.amount, type, month, createdFrom: record.id, now,
    });
    return { subscription: created, changed: true };
  }

  const others = records.filter((r) => r.id !== record.id && r.subscriptionId === sub.id);
  if (others.some((r) => monthOf(r.date) === month)) {
    return { error: `這個月已經記過「${sub.name}」了` };
  }

  const next = adjust(sub, { month, record, old, isOnlyRecord: others.length === 0 });
  return { subscription: next === sub ? sub : { ...next, updatedAt: now }, changed: next !== sub };
}

/** 紀錄的月份或金額改了，清單要不要跟著修正 */
function adjust(sub, { month, record, old, isOnlyRecord }) {
  if (sub.endMonth && month >= sub.endMonth) return sub; // 已取消的不動
  const isOrigin = sub.createdFrom === record.id && isOnlyRecord;
  let next = sub;

  // 打錯金額後修正：由這筆紀錄建立的清單金額也一起修正
  if (isOrigin && old && next.prices.length === 1 && next.prices[0].amount === old.amount && old.amount !== record.amount) {
    next = { ...next, prices: [{ from: next.startMonth, amount: record.amount }] };
  }
  if (month === next.startMonth) return next;

  if (next.type === 'once' || (isOrigin && month > next.startMonth && next.prices.length === 1)) {
    return { ...next, startMonth: month, prices: [{ from: month, amount: next.prices[0].amount }] };
  }
  // 補記更早的月份：把開始月份往前移
  if (month < next.startMonth) {
    return { ...next, startMonth: month, prices: [{ from: month, amount: record.amount }, ...next.prices] };
  }
  return next;
}
