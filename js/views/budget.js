// 預算頁：這個月的明細，以及過去月份的結果。

import { budgetHistory, monthSummary } from '../budget.js';
import { formatMonth, monthOf, todayKey } from '../dates.js';
import { backButton, el, toast } from '../dom.js';
import { formatAmount } from '../records.js';
import { amountPad } from './amount-pad.js';

const signed = (n) => (n < 0 ? `−${formatAmount(-n)}` : formatAmount(n));

export async function budgetView({ store }) {
  const today = todayKey();
  const data = await store.loadAll();
  const now = monthSummary({ ...data, today, month: monthOf(today) });
  const history = budgetHistory({ ...data, today });
  const over = now.remaining < 0;

  return el('div', { class: 'page' },
    el('header', { class: 'title-row' },
      el('h1', { class: 'page-title' }, `${formatMonth(now.month)}預算`),
      el('a', { class: 'text-link', href: '#/budget/edit' }, now.budget === null ? '設定' : '修改')
    ),
    now.budget === null
      ? el('p', { class: 'muted' }, '還沒設定這個月的預算。')
      : [
          el('p', { class: 'muted' }, over ? '超支' : '還剩'),
          el('p', { class: over ? 'big-number danger-text' : 'big-number' }, formatAmount(Math.abs(now.remaining))),
          bar(now),
        ],
    el('div', { class: 'card lines' },
      line('本月預算', now.budget === null ? '未設定' : formatAmount(now.budget)),
      el('a', { class: 'line', href: '#/subscriptions' },
        el('span', {}, el('i', { class: 'dot sub' }), '訂閱費 ›'), el('span', {}, signed(-now.subscriptions))),
      line([el('i', { class: 'dot spent' }), '已花（不含訂閱費）'], signed(-now.spent)),
      line([el('i', { class: 'dot planned' }), '預定'], signed(-now.planned))
    ),
    el('h2', { class: 'gap-top' }, '過去的月份'),
    history.length
      ? history.map((h) =>
          el('div', { class: 'history' },
            el('div', { class: 'line' },
              el('strong', {}, formatMonth(h.month)),
              h.remaining === null
                ? el('span', { class: 'muted' }, '未設定預算')
                : el('strong', { class: h.remaining < 0 ? 'danger-text' : '' },
                    `${h.remaining < 0 ? '超支' : '剩'} ${formatAmount(Math.abs(h.remaining))}`)
            ),
            el('p', { class: 'muted small' },
              `${h.budget === null ? '' : `預算 ${formatAmount(h.budget)}，`}共花 ${formatAmount(h.total)}`)
          ))
      : el('p', { class: 'muted empty' }, '下個月開始，這裡會列出每個月的結果。')
  );
}

const line = (label, value) => el('div', { class: 'line' }, el('span', {}, label), el('span', {}, value));

/** 長條圖：訂閱費、已花、預定占預算的比例。超支時以總支出為全長 */
function bar({ budget, subscriptions, spent, planned }) {
  const full = Math.max(budget, subscriptions + spent + planned, 1);
  const part = (name, amount) => el('span', { class: name, style: `width:${(amount / full) * 100}%` });
  return el('div', { class: 'bar-chart', 'aria-hidden': 'true' },
    part('sub', subscriptions), part('spent', spent), part('planned', planned));
}

/** 設定或修改本月預算 */
export async function budgetEditView({ store, back }) {
  const month = monthOf(todayKey());
  const data = await store.loadAll();
  const current = monthSummary({ ...data, today: todayKey(), month }).budget;
  const pad = amountPad(current);

  const save = async () => {
    if (pad.get() <= 0) return toast('請輸入預算金額');
    try {
      await store.saveBudget(month, pad.get());
    } catch {
      return toast('沒有存成功，請再試一次');
    }
    toast('預算已更新');
    back('#/budget');
  };

  return el('div', { class: 'page entry' },
    el('header', { class: 'bar' }, backButton(() => back('#/budget')), el('h1', {}, `${formatMonth(month)}預算`)),
    pad.display,
    el('p', { class: 'muted' }, '全部生活費都算在內。之後的月份會沿用這個金額，過去的月份不變。'),
    pad.keypad,
    el('button', { type: 'button', class: 'button primary', onclick: save }, '儲存')
  );
}
