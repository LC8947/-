// 預算頁：這個月和未來月份的明細，以及過去月份的結果。

import { budgetFor, budgetHistory, monthSummary } from '../budget.js';
import { addMonths, formatMonth, monthOf, todayKey } from '../dates.js';
import { backButton, el, segment, toast } from '../dom.js';
import { formatAmount } from '../records.js';
import { amountPad } from './amount-pad.js';

const signed = (n) => (n < 0 ? `−${formatAmount(-n)}` : formatAmount(n));

// 可以提前設定到幾個月後
const MONTHS_AHEAD = 12;

/** 網址或瀏覽紀錄裡的月份；不在可設定的範圍時回到這個月 */
function pickMonth(month) {
  const current = monthOf(todayKey());
  const ok = /^\d{4}-\d{2}$/.test(month ?? '') && month >= current && month <= addMonths(current, MONTHS_AHEAD);
  return ok ? month : current;
}

export async function budgetView({ store, remember }) {
  const today = todayKey();
  const data = await store.loadAll();
  let month = pickMonth(history.state?.budgetMonth);

  const page = el('div', { class: 'page' });
  const move = (count) => {
    month = addMonths(month, count);
    remember({ budgetMonth: month });
    draw();
  };
  const arrow = (text, label, count) =>
    el('button', {
      type: 'button', class: 'arrow', 'aria-label': label, disabled: pickMonth(addMonths(month, count)) !== addMonths(month, count),
      onclick: () => move(count),
    }, text);

  function draw() {
    const isCurrent = month === monthOf(today);
    page.replaceChildren(
      el('div', { class: 'month-head' },
        arrow('‹', '上個月', -1),
        el('h1', { 'aria-live': 'polite' }, `${formatMonth(month)}預算`),
        arrow('›', '下個月', 1)
      ),
      ...summary(monthSummary({ ...data, today, month }), isCurrent),
      ...(isCurrent ? past(budgetHistory({ ...data, today })) : [])
    );
  }
  draw();
  return page;
}

function summary(m, isCurrent) {
  const over = m.remaining < 0;
  const edit = el('a', { class: 'text-link', href: `#/budget/edit/${m.month}` }, m.budget === null ? '設定' : '修改');
  const subs = [el('span', {}, el('i', { class: 'dot sub' }), isCurrent ? '訂閱費 ›' : '訂閱費'), el('span', {}, signed(-m.subscriptions))];
  return [
    el('div', { class: 'title-row' },
      el('p', { class: 'muted' }, m.budget === null ? '還沒設定這個月的預算。' : over ? '超支' : isCurrent ? '還剩' : '預計可以花'),
      edit),
    ...(m.budget === null ? [] : [
      el('p', { class: over ? 'big-number danger-text' : 'big-number' }, formatAmount(Math.abs(m.remaining))),
      bar(m),
    ]),
    el('div', { class: 'card lines' },
      line(isCurrent ? '本月預算' : '預算', m.budget === null ? '未設定' : formatAmount(m.budget)),
      isCurrent ? line('收入（加進預算）', plus(m.income)) : null,
      m.incomeLater ? line('預定收入（到那天才加）', plus(m.incomeLater), 'muted') : null,
      isCurrent
        ? el('a', { class: 'line', href: '#/subscriptions' }, subs)
        : el('div', { class: 'line' }, subs),
      isCurrent ? line([el('i', { class: 'dot spent' }), '已花（不含訂閱費）'], signed(-m.spent)) : null,
      line([el('i', { class: 'dot planned' }), '預定'], signed(-m.planned))
    ),
    m.incomeOther
      ? el('p', { class: 'muted small note' }, `另有收入 ${formatAmount(m.incomeOther)}，只做紀錄，沒有加進預算。`)
      : null,
  ].filter(Boolean);
}

function past(history) {
  return [
    el('h2', { class: 'gap-top' }, '過去的月份'),
    ...(history.length
      ? history.map((h) =>
          el('div', { class: 'history' },
            el('div', { class: 'line' },
              el('strong', {}, formatMonth(h.month)),
              h.remaining === null
                ? el('span', { class: 'muted' }, '未設定預算')
                : el('strong', { class: h.remaining < 0 ? 'danger-text' : '' },
                    `${h.remaining < 0 ? '超支' : '剩'} ${formatAmount(Math.abs(h.remaining))}`)
            ),
            el('p', { class: 'muted small' }, [
              h.budget !== null && `預算 ${formatAmount(h.budget)}`,
              h.income > 0 && `收入 ${formatAmount(h.income)}`,
              `共花 ${formatAmount(h.total)}`,
            ].filter(Boolean).join('，'))
          ))
      : [el('p', { class: 'muted empty' }, '下個月開始，這裡會列出每個月的結果。')]),
  ];
}

const plus = (n) => (n ? `＋${formatAmount(n)}` : '0');
const line = (label, value, style = '') =>
  el('div', { class: `line ${style}` }, el('span', {}, label), el('span', {}, value));

/** 長條圖：訂閱費、已花、預定占可用金額（預算＋收入）的比例。超支時以總支出為全長 */
function bar({ budget, income, subscriptions, spent, planned }) {
  const full = Math.max(budget + income, subscriptions + spent + planned, 1);
  const part = (name, amount) => el('span', { class: name, style: `width:${(amount / full) * 100}%` });
  return el('div', { class: 'bar-chart', 'aria-hidden': 'true' },
    part('sub', subscriptions), part('spent', spent), part('planned', planned));
}

/** 設定或修改某個月的預算。沒有指定月份時是這個月 */
export async function budgetEditView({ store, back }, param) {
  const month = pickMonth(param);
  const budgets = await store.listBudgets();
  const pad = amountPad(budgetFor(budgets, month));
  let onlyThisMonth = Boolean(budgets.find((b) => b.month === month)?.only);

  const scope = el('div', { class: 'helper' });
  const drawScope = () => {
    const later = budgets.filter((b) => b.month > month).map((b) => b.month).sort();
    scope.replaceChildren(
      segment([{ value: false, text: '之後都用這個金額' }, { value: true, text: '只改這個月' }], onlyThisMonth, (value) => {
        onlyThisMonth = value;
        drawScope();
      }, '套用範圍'),
      el('p', { class: 'muted small' },
        onlyThisMonth
          ? '其他月份的預算不變。'
          : later.length
            ? `之前的月份不變；${later.map((m) => formatMonth(m)).join('、')}已經另外設定，也不會變。`
            : '之前的月份不變。')
    );
  };
  drawScope();

  const save = async () => {
    if (pad.get() <= 0) return toast('請輸入預算金額');
    try {
      await store.saveBudget(month, pad.get(), { onlyThisMonth });
    } catch {
      return toast('沒有存成功，請再試一次');
    }
    toast(`${formatMonth(month)}預算已更新`);
    back('#/budget');
  };

  return el('div', { class: 'page entry' },
    el('header', { class: 'bar' }, backButton(() => back('#/budget')), el('h1', {}, `${formatMonth(month)}預算`)),
    pad.display,
    el('p', { class: 'muted' }, '全部生活費都算在內。'),
    scope,
    pad.keypad,
    el('button', { type: 'button', class: 'button primary', onclick: save }, '儲存')
  );
}
