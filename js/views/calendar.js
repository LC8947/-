// 紀錄頁的「行事曆」：一個月的花費與預定，點日期看當天的紀錄。

import { addMonths, formatDate, monthGrid, monthOf, relativeLabel, todayKey } from '../dates.js';
import { el } from '../dom.js';
import { compactAmount, formatAmount, sortNewestFirst, sumAmount } from '../records.js';
import { rowMaker } from './record-row.js';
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
    const records = data.records.filter((r) => monthOf(r.date) === month);
    const byDay = groupByDay(records);
    const spent = sumAmount(records.filter((r) => r.date <= today));
    const planned = sumAmount(records.filter((r) => r.date > today));
    const [year, m] = month.split('-').map(Number);

    body.replaceChildren(
      el('div', { class: 'month-head' },
        el('button', { type: 'button', class: 'arrow', 'aria-label': '上個月', onclick: () => move(-1) }, '‹'),
        el('h1', { 'aria-live': 'polite' }, `${year} 年 ${m} 月`),
        el('button', { type: 'button', class: 'arrow', 'aria-label': '下個月', onclick: () => move(1) }, '›')
      ),
      el('p', { class: 'month-total' },
        el('span', { class: 'muted' }, `已花 ${formatAmount(spent)}`),
        el('span', { class: 'accent-text' }, `預定 ${formatAmount(planned)}`)
      ),
      el('div', { class: 'calendar' },
        WEEK.map((w) => el('span', { class: 'muted small', 'aria-hidden': 'true' }, w)),
        monthGrid(month).map((day) => (day ? cell(day, byDay.get(day)) : el('span')))
      ),
      selected ? dayDetail(selected, byDay.get(selected) ?? []) : el('p', { class: 'muted empty' }, '點一個日期，看當天的紀錄。')
    );
  }

  function cell(day, records) {
    const total = records ? sumAmount(records) : 0;
    const classes = ['cell'];
    if (day === today) classes.push('today');
    if (day > today && records) classes.push('planned');
    return el('button', {
      type: 'button',
      class: classes.join(' '),
      'aria-pressed': String(day === selected),
      'aria-label': `${formatDate(day)}${records ? `，${day > today ? '預定' : '花了'} ${formatAmount(total)} 元` : ''}`,
      onclick: () => {
        selected = day;
        draw();
      },
    }, String(Number(day.slice(8))), el('small', {}, records ? compactAmount(total) : ''));
  }

  function dayDetail(day, records) {
    const label = relativeLabel(day);
    return el('section', { class: 'day' },
      el('h2', { class: 'day-head' },
        el('span', {}, formatDate(day), label ? el('span', { class: 'tag' }, label) : null),
        el('span', {}, records.length ? formatAmount(sumAmount(records)) : '')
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
