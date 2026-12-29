// 記收入與編輯收入。

import { INCOME } from '../categories.js';
import { formatDate, formatMonth, monthOf, todayKey } from '../dates.js';
import { requestPersistence } from '../db.js';
import { backButton, confirmDialog, el, toast } from '../dom.js';
import { iconTile } from '../icons.js';
import { formatAmount, recentNotes, validateRecord } from '../records.js';
import { amountPad } from './amount-pad.js';
import { chip, chips, dateField, textField } from './fields.js';

/** 回傳收入畫面的內容。kindSwitch 是「支出／收入」切換，編輯時不顯示 */
export function incomeForm({ store, back }, { editing, date, incomes, kindSwitch }) {
  const state = {
    date: editing?.date ?? date,
    note: editing?.note ?? '',
    toBudget: editing?.toBudget ?? false,
  };
  let saving = false;

  const pad = amountPad(editing?.amount ?? 0);
  const note = textField({
    value: state.note, placeholder: '例如：薪水、獎金', label: '備註', oninput: (text) => (state.note = text),
  });
  const recent = recentNotes(incomes, INCOME.id);

  const budgetLabel = el('span');
  const hint = el('p', { class: 'muted small' });
  const toggle = el('input', {
    type: 'checkbox', role: 'switch', class: 'switch', checked: state.toBudget,
    onchange: () => {
      state.toBudget = toggle.checked;
      drawBudget();
    },
  });
  function drawBudget() {
    const today = todayKey();
    const month = monthOf(state.date);
    const thisMonth = month === monthOf(today);
    budgetLabel.textContent = `加進${thisMonth ? '本月' : ` ${formatMonth(month)}`}預算`;
    if (!state.toBudget) hint.textContent = '只留紀錄，每日餐費不變。';
    else if (state.date > today) hint.textContent = '到了那天才會加進預算。';
    else if (thisMonth) hint.textContent = '這筆錢可以花，每日餐費會變多。';
    else hint.textContent = '會加進那個月的預算，這個月不變。';
  }
  drawBudget();

  async function save() {
    if (saving) return;
    const input = { ...state, id: editing?.id, amount: pad.get(), categoryId: INCOME.id };
    const error = validateRecord(input);
    if (error) return toast(error);
    saving = true;
    try {
      await store.saveIncome(input);
    } catch {
      saving = false;
      return toast('沒有存成功，請再試一次');
    }
    requestPersistence();
    toast(editing ? '已更新' : `已記下 收入 ${formatAmount(input.amount)} 元`);
    back();
  }

  async function remove() {
    const yes = await confirmDialog({
      title: '要刪除這筆收入嗎？',
      detail: `${formatDate(editing.date)}　${editing.note || INCOME.name}　${formatAmount(editing.amount)} 元`,
      confirmText: '刪除',
    });
    if (!yes) return;
    try {
      await store.deleteIncome(editing.id);
    } catch {
      return toast('沒有刪除成功，請再試一次');
    }
    toast('已刪除');
    back();
  }

  return [
    el('header', { class: 'bar' },
      backButton(() => back()),
      kindSwitch ?? el('div', { class: 'category' }, iconTile(INCOME), el('h1', {}, INCOME.name)),
      editing ? el('button', { type: 'button', class: 'text-button danger-text', onclick: remove }, '刪除') : ''
    ),
    pad.display,
    dateField(state.date, (value) => {
      state.date = value;
      drawBudget();
    }),
    note,
    recent.length
      ? chips('最近用過的備註', recent.map((text) => chip(text, () => {
          state.note = text;
          note.value = text;
        })))
      : '',
    el('div', {},
      el('label', { class: 'switch-row' }, budgetLabel, toggle),
      hint),
    pad.keypad,
    el('button', { type: 'button', class: 'button primary', onclick: save }, '儲存'),
  ];
}
