// 記支出和記收入共用的輸入元件。

import { parseDateKey, relativeLabel, todayKey } from '../dates.js';
import { el } from '../dom.js';
import { MAX_NOTE_LENGTH } from '../records.js';

/** 日期列。onchange 會收到新的日期 */
export function dateField(value, onchange) {
  const text = el('span');
  const input = el('input', {
    type: 'date',
    class: 'date',
    'aria-label': '日期',
    value,
    onchange: () => {
      // iPhone 的日期選單可以按「清除」，這時回到今天
      if (!parseDateKey(input.value)) input.value = todayKey();
      draw();
      onchange(input.value);
    },
  });
  const draw = () => {
    const label = relativeLabel(input.value);
    text.replaceChildren('日期', label ? el('span', { class: 'tag' }, label) : '');
  };
  draw();
  return el('label', { class: 'date-row' }, text, input);
}

/** 單行文字。按鍵盤的「完成」會收起鍵盤 */
export function textField({ value, placeholder, label, oninput }) {
  const input = el('input', {
    type: 'text',
    class: 'field',
    placeholder,
    'aria-label': label,
    maxlength: MAX_NOTE_LENGTH,
    autocomplete: 'off',
    enterkeyhint: 'done',
    value,
    oninput: () => oninput?.(input.value),
    onkeydown: (e) => {
      // isComposing：注音選字時按 Enter 不算完成
      if (e.key === 'Enter' && !e.isComposing) input.blur();
    },
  });
  return input;
}

/** 一列文字加開關。回傳 { row, label, input }，label 的文字可以再改 */
export function switchField(text, checked, onchange) {
  const label = el('span', {}, text);
  const input = el('input', {
    type: 'checkbox', role: 'switch', class: 'switch', checked, onchange: () => onchange(input.checked),
  });
  return { row: el('label', { class: 'switch-row' }, label, input), label, input };
}

export const chips = (label, items) => el('div', { class: 'chips', role: 'group', 'aria-label': label }, items);

export const chip = (text, onclick, selected = false) =>
  el('button', { type: 'button', class: 'chip', 'aria-pressed': selected ? 'true' : undefined, onclick }, text);
