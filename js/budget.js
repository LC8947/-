// 預算計算。只有純函式，公式的說明請看每個函式上方。
//
// 「一般支出」是指沒有連到訂閱費清單的紀錄。訂閱費另外用清單計算，避免重複扣款。

import { addMonths, daysInMonth, monthOf } from './dates.js';
import { sumAmount } from './records.js';
import { subscriptionTotal } from './subscriptions.js';

/**
 * 某個月的預算。每個月最多一筆設定：{ month, amount, only }
 *   only    只用在這個月的金額，優先使用
 *   amount  從這個月開始一直沿用的金額
 * 沒有設定時沿用之前最近一次的 amount，都沒有則是 null
 */
export function budgetFor(budgets, month) {
  const only = budgets.find((b) => b.month === month)?.only;
  if (only) return only;
  const latest = budgets
    .filter((b) => b.month <= month && b.amount)
    .sort((a, b) => (a.month < b.month ? -1 : 1))
    .at(-1);
  return latest?.amount ?? null;
}

/**
 * 某個月的收支。
 * 本月剩餘 = 預算 + 收入 − 訂閱費 − 已花 − 預定（預定是今天之後的一般支出）
 * 收入只算「加進預算」而且日期已經到的；還沒到的放在 incomeLater，沒加進預算的放在 incomeOther
 */
export function monthSummary({ month, today, budgets, subs, records, incomes = [] }) {
  const normal = records.filter((r) => !r.subscriptionId && monthOf(r.date) === month);
  const budget = budgetFor(budgets, month);
  const subscriptions = subscriptionTotal(subs, records, month);
  const spent = sumAmount(normal.filter((r) => r.date <= today));
  const planned = sumAmount(normal.filter((r) => r.date > today));
  const received = incomes.filter((i) => monthOf(i.date) === month);
  const income = sumAmount(received.filter((i) => i.toBudget && i.date <= today));
  const incomeLater = sumAmount(received.filter((i) => i.toBudget && i.date > today));
  const incomeOther = sumAmount(received.filter((i) => !i.toBudget));
  return {
    month, budget, subscriptions, spent, planned, income, incomeLater, incomeOther,
    remaining: budget === null ? null : budget + income - subscriptions - spent - planned,
  };
}

/**
 * 今天的餐費。
 * 可分配 = 預算 + 收入 − 訂閱費 − 昨天以前的一般支出 − 今天的非餐費支出 − 今天之後的預定
 * 今日額度 = 可分配 ÷ 剩餘天數（含今天），無條件捨去，最少是 0
 * 今天還可以花 = 今日額度 − 今天的餐費
 */
export function dailyMeal({ today, budgets, subs, records, incomes, mealIds }) {
  const month = monthOf(today);
  const summary = monthSummary({ month, today, budgets, subs, records, incomes });
  const daysLeft = daysInMonth(month) - Number(today.slice(8)) + 1;
  const mealToday = sumAmount(
    records.filter((r) => r.date === today && !r.subscriptionId && mealIds.has(r.categoryId))
  );
  if (summary.budget === null) return { ...summary, daysLeft, mealToday, quota: null, left: null, status: 'no-budget' };

  const pool = summary.remaining + mealToday;
  const quota = Math.max(0, Math.floor(pool / daysLeft));
  const left = quota - mealToday;
  let status = 'ok';
  if (pool <= 0 && summary.remaining < 0) status = 'month-over';
  else if (left < 0) status = 'today-over';
  return { ...summary, daysLeft, mealToday, quota, left, status };
}

/** 過去月份的結果，新的在前。只列有花費紀錄，或有預算的月份 */
export function budgetHistory({ today, budgets, subs, records, incomes }) {
  const current = monthOf(today);
  const recorded = new Set(records.map((r) => monthOf(r.date)));
  const firstBudget = budgets.map((b) => b.month).sort()[0];
  const first = [...recorded, ...(firstBudget ? [firstBudget] : [])].sort()[0];
  const history = [];
  if (!first) return history;
  for (let month = addMonths(current, -1); month >= first; month = addMonths(month, -1)) {
    if (!recorded.has(month) && budgetFor(budgets, month) === null) continue;
    const s = monthSummary({ month, today, budgets, subs, records, incomes });
    history.push({ month, budget: s.budget, income: s.income, total: s.subscriptions + s.spent, remaining: s.remaining });
  }
  return history;
}
