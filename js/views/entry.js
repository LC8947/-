// 記一筆與編輯共用的畫面：選項目 → 輸入金額、備註、日期 → 儲存。

import { confirmDialog, el, toast } from '../dom.js';
import { formatDate, parseDateKey, relativeLabel, todayKey } from '../dates.js';
import { requestPersistence } from '../db.js';
import { iconTile } from '../icons.js';
import { formatAmount, MAX_NOTE_LENGTH, pressKey, recentNotes, validateRecord } from '../records.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'back'];

export async function entryView({ store, go, back }, id) {
  const [categories, records] = await Promise.all([store.listCategories(), store.listRecords()]);
  const editing = id ? records.find((r) => r.id === id) : null;
  if (id && !editing) {
    go('#/', { replace: true });
    return el('div');
  }

  const state = {
    categoryId: editing?.categoryId ?? null,
    amount: editing ? String(editing.amount) : '',
    note: editing?.note ?? '',
    date: editing?.date ?? todayKey(),
  };
  const page = el('div', { class: 'page entry' });
  let saving = false;

  const backButton = (onclick) =>
    el('button', { type: 'button', class: 'back', 'aria-label': '返回', onclick }, '‹');

  function showPicker() {
    page.replaceChildren(
      el('header', { class: 'bar' },
        backButton(() => (state.categoryId ? showForm() : back())),
        el('h1', {}, '花在哪裡？')
      ),
      el('div', { class: 'grid' },
        categories
          .filter((c) => !c.hidden || c.id === state.categoryId)
          .map((c) =>
            el('button', {
              type: 'button',
              class: 'pick',
              onclick: () => {
                state.categoryId = c.id;
                showForm();
              },
            }, iconTile(c), el('span', {}, c.name))
          )
      )
    );
    window.scrollTo(0, 0);
  }

  function showForm() {
    const category = categories.find((c) => c.id === state.categoryId);

    const amount = el('output', { class: 'amount', 'aria-label': '金額' });
    const drawAmount = () => {
      amount.textContent = `$${formatAmount(state.amount || 0)}`;
      amount.classList.toggle('zero', !state.amount);
    };

    const dateText = el('span');
    const drawDate = () => {
      const label = relativeLabel(state.date);
      dateText.replaceChildren('日期', label ? el('span', { class: 'tag' }, label) : '');
    };
    const date = el('input', {
      type: 'date',
      class: 'date',
      'aria-label': '日期',
      value: state.date,
      onchange: () => {
        // iPhone 的日期選單可以按「清除」，這時回到今天
        state.date = parseDateKey(date.value) ? date.value : todayKey();
        date.value = state.date;
        drawDate();
      },
    });

    const note = el('input', {
      type: 'text',
      class: 'field',
      placeholder: '哪一家店的什麼？',
      'aria-label': '備註',
      maxlength: MAX_NOTE_LENGTH,
      autocomplete: 'off',
      enterkeyhint: 'done',
      value: state.note,
      oninput: () => (state.note = note.value),
      onkeydown: (e) => {
        // isComposing：注音選字時按 Enter 不算完成
        if (e.key === 'Enter' && !e.isComposing) note.blur();
      },
    });

    const recent = recentNotes(records, state.categoryId);

    page.replaceChildren(
      el('header', { class: 'bar' },
        backButton(() => (editing ? back() : showPicker())),
        el('button', { type: 'button', class: 'category', 'aria-label': `項目：${category.name}，點一下更換`, onclick: showPicker },
          iconTile(category), el('span', {}, category.name)),
        editing ? el('button', { type: 'button', class: 'text-button danger-text', onclick: remove }, '刪除') : null
      ),
      amount,
      el('label', { class: 'date-row' }, dateText, date),
      note,
      recent.length
        ? el('div', { class: 'chips', role: 'group', 'aria-label': '最近用過的備註' },
            recent.map((text) =>
              el('button', {
                type: 'button',
                class: 'chip',
                onclick: () => {
                  state.note = text;
                  note.value = text;
                },
              }, text)
            ))
        : '',
      el('div', { class: 'keypad' },
        KEYS.map((key) =>
          el('button', {
            type: 'button',
            'aria-label': key === 'back' ? '刪除一位數' : key,
            onclick: () => {
              state.amount = pressKey(state.amount, key);
              drawAmount();
            },
          }, key === 'back' ? '⌫' : key)
        )),
      el('button', { type: 'button', class: 'button primary', onclick: save }, '儲存')
    );
    drawAmount();
    drawDate();
    window.scrollTo(0, 0);
  }

  async function save() {
    if (saving) return;
    const input = { ...state, id: editing?.id, amount: Number(state.amount) };
    const error = validateRecord(input);
    if (error) return toast(error);
    saving = true;
    try {
      await store.saveRecord(input);
    } catch {
      saving = false;
      return toast('沒有存成功，請再試一次');
    }
    requestPersistence();
    const name = categories.find((c) => c.id === state.categoryId).name;
    toast(editing ? '已更新' : `已記下 ${name} ${formatAmount(input.amount)} 元`);
    back();
  }

  async function remove() {
    const name = categories.find((c) => c.id === editing.categoryId).name;
    const yes = await confirmDialog({
      title: '要刪除這筆紀錄嗎？',
      detail: `${formatDate(editing.date)}　${editing.note || name}　${formatAmount(editing.amount)} 元`,
      confirmText: '刪除',
    });
    if (!yes) return;
    try {
      await store.deleteRecord(editing.id);
    } catch {
      return toast('沒有刪除成功，請再試一次');
    }
    toast('已刪除');
    back();
  }

  if (editing) showForm();
  else showPicker();
  return page;
}
