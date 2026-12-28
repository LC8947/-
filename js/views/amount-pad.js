// 金額顯示和數字鍵盤。記一筆、修改預算、訂閱費共用。

import { el } from '../dom.js';
import { formatAmount, pressKey } from '../records.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'back'];

/** 回傳 { display, keypad, get(), set(金額) }，display 和 keypad 自行放到畫面上 */
export function amountPad(amount, onchange = () => {}) {
  let text = amount ? String(amount) : '';
  const display = el('output', { class: 'amount', 'aria-label': '金額' });
  const draw = () => {
    display.textContent = `$${formatAmount(text || 0)}`;
    display.classList.toggle('zero', !text);
  };
  const update = (next) => {
    text = next;
    draw();
    onchange(Number(text));
  };
  const keypad = el('div', { class: 'keypad' },
    KEYS.map((key) =>
      el('button', {
        type: 'button',
        'aria-label': key === 'back' ? '刪除一位數' : key,
        onclick: () => update(pressKey(text, key)),
      }, key === 'back' ? '⌫' : key)
    ));
  draw();
  return { display, keypad, get: () => Number(text), set: (value) => update(value ? String(value) : '') };
}
