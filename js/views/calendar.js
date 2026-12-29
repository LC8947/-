// 紀錄頁的「行事曆」：一個月的花費與預定，點日期看當天的紀錄。

import { addMonths, formatDate, monthGrid, monthOf, relativeLabel, todayKey } from '../dates.js';
import { el } from '../dom.js';
import { compactAmount, formatAmount, sortNewestFirst, totals } from '../records.js';
import { dayTotal, rowMaker } from './record-row.js';
import { modeSwitch } from './records.js';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

export async function calendarView({ store, go, remember }) {
  const today = todayKey();
  const data = await store.loadAll();
  let month = history.state?.month ?? monthOf(today);
  let selected = history.state?.day ?? today;

  const body = el('div');
  const leave = (hash) => {
    remember({ month, day: selected, scrollY: window.scrollY });
    go(hash);
  };
  const row = rowMaker(data, (r) => leave(`#/edit/${r.id}`));

  const move = (count) => {
    month = addMonths(month, count);
    selected = month === monthOf(today) ? today : null;
    draw();
  };

  function draw() {
    const records = [...data.records, ...data.incomes].filter((r) => monthOf(r.date) === month);
    const byDay = groupByDay(records);
    const past = totals(records.filter((r) => r.date <= today));
    const future = totals(records.filter((r) => r.date > today));
    const [year, m] = month.split('-').map(Number);

    body.replaceChildren(
      el('div', { class: 'month-head' },
        el('button', { type: 'button', class: 'arrow', 'aria-label': '上個月', onclick: () => move(-1) }, '‹'),
        el('h1', { 'aria-live': 'polite' }, `${year} 年 ${m} 月`),
        el('button', { type: 'button', class: 'arrow', 'aria-label': '下個月', onclick: () => move(1) }, '›')
      ),
      el('p', { class: 'month-total' },
        el('span', { class: 'muted' }, `已花 ${formatAmount(past.expense)}`),
        el('span', { class: 'accent-text' }, `預定 ${formatAmount(future.expense)}`),
        past.income ? el('span', { class: 'income-text' }, `收入 ＋${formatAmount(past.income)}`) : null,
        future.income ? el('span', { class: 'income-text' }, `預定收入 ＋${formatAmount(future.income)}`) : null
      ),
      el('div', { class: 'calendar' },
        WEEK.map((w) => el('span', { class: 'muted small', 'aria-hidden': 'true' }, w)),
        monthGrid(month).map((day) => (day ? cell(day, byDay.get(day)) : el('span')))
      ),
      selected ? dayDetail(selected, byDay.get(selected) ?? []) : el('p', { class: 'muted empty' }, '點一個日期，看當天的紀錄。')
    );
  }

  function cell(day, records = []) {
    const { expense, income } = totals(records);
    const future = day > today;
    const classes = ['cell'];
    if (day === today) classes.push('today');
    if (future && records.length) classes.push('planned');
    if (!expense && income) classes.push('income-only');
    const spoken = [
      formatDate(day),
      expense && `${future ? '預定' : '花了'} ${formatAmount(expense)} 元`,
      income && `${future ? '預定收入' : '收入'} ${formatAmount(income)} 元`,
    ].filter(Boolean).join('，');
    return el('button', {
      type: 'button',
      class: classes.join(' '),
      'aria-pressed': String(day === selected),
      'aria-label': spoken,
      onclick: () => {
        selected = day;
        draw();
      },
    }, String(Number(day.slice(8))), 
      expense ? el('small', {}, compactAmount(expense)) : null,
      income ? el('small', { class: 'plus' }, `+${compactAmount(income, 10_000)}`) : null);
  }

  function dayDetail(day, records) {
    const label = relativeLabel(day);
    return el('section', { class: 'day' },
      el('h2', { class: 'day-head' },
        el('span', {}, formatDate(day), label ? el('span', { class: 'tag' }, label) : null),
        dayTotal(records)
      ),
      records.length ? sortNewestFirst(records).map(row) : el('p', { class: 'muted empty' }, '這天沒有紀錄'),
      el('button', { type: 'button', class: 'button', onclick: () => leave(`#/add/${day}`) }, '＋ 在這天記一筆')
    );
  }

  draw();
  return el('div', { class: 'page' }, modeSwitch('#/calendar', go), body);
}

function groupByDay(records) {
  const map = new Map();
  for (const r of records) map.set(r.date, [...(map.get(r.date) ?? []), r]);
  return map;
}
