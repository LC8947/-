// 記一筆與編輯共用的畫面：選項目 → 輸入金額、備註、日期 → 儲存。

import { SUBSCRIPTION_ID } from '../categories.js';
import { formatDate, monthOf, parseDateKey, relativeLabel, todayKey } from '../dates.js';
import { requestPersistence, UserError } from '../db.js';
import { backButton, confirmDialog, el, segment, toast } from '../dom.js';
import { iconTile } from '../icons.js';
import { formatAmount, MAX_NOTE_LENGTH, recentNotes, validateRecord } from '../records.js';
import { findSubscription, isActive, priceIn, subscriptionLines } from '../subscriptions.js';
import { amountPad } from './amount-pad.js';
import { TYPES } from './subscriptions.js';

/** 新增一筆。date 是從行事曆點進來的日期 */
export const addView = (ctx, date) => entryView(ctx, null, date);

export async function editView(ctx, id) {
  const record = await ctx.store.getRecord(id);
  if (record) return entryView(ctx, record);
  ctx.go('#/', { replace: true });
  return el('div');
}

async function entryView({ store, back }, editing, startDate) {
  const { categories, records, subs } = await store.loadAll();
  const state = {
    categoryId: editing?.categoryId ?? null,
    amount: editing?.amount ?? 0,
    note: editing?.note ?? '',
    date: editing?.date ?? (parseDateKey(startDate) ? startDate : todayKey()),
    subscriptionType: subs.find((s) => s.id === editing?.subscriptionId)?.type ?? 'monthly',
  };
  const page = el('div', { class: 'page entry' });
  let saving = false;

  const nameOf = (id) => categories.find((c) => c.id === id).name;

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
    const isSubscription = category.id === SUBSCRIPTION_ID;
    const pad = amountPad(state.amount, (value) => (state.amount = value));

    const dateText = el('span');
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
        drawHelper();
      },
    });
    const drawDate = () => {
      const label = relativeLabel(state.date);
      dateText.replaceChildren('日期', label ? el('span', { class: 'tag' }, label) : '');
    };

    const note = el('input', {
      type: 'text',
      class: 'field',
      placeholder: isSubscription ? '訂閱的名稱' : '哪一家店的什麼？',
      'aria-label': isSubscription ? '訂閱的名稱' : '備註',
      maxlength: MAX_NOTE_LENGTH,
      autocomplete: 'off',
      enterkeyhint: 'done',
      value: state.note,
      oninput: () => {
        state.note = note.value;
        if (isSubscription) drawHelper();
      },
      onkeydown: (e) => {
        // isComposing：注音選字時按 Enter 不算完成
        if (e.key === 'Enter' && !e.isComposing) note.blur();
      },
    });
    const setNote = (text) => {
      state.note = text;
      note.value = text;
    };

    // 備註下方：一般項目顯示最近的備註，訂閱費顯示清單
    const helper = el('div', { class: 'helper' });
    const drawHelper = () =>
      helper.replaceChildren(...(isSubscription ? subscriptionHelper() : recentHelper()));

    const recentHelper = () => {
      const recent = recentNotes(records, state.categoryId);
      if (recent.length === 0) return [];
      return [chips('最近用過的備註', recent.map((text) => chip(text, () => setNote(text))))];
    };

    function subscriptionHelper() {
      const month = monthOf(state.date);
      const lines = subscriptionLines(subs, records.filter((r) => r.id !== editing?.id), month);
      const matched = matchedSubscription(month);
      return [
        lines.length
          ? chips('訂閱費清單', lines.map(({ sub, record, amount }) =>
              chip(`${sub.name} ${record ? '已記帳' : formatAmount(amount)}`, () => {
                if (record) return toast(`這個月已經記過「${sub.name}」了`);
                setNote(sub.name);
                pad.set(priceIn(sub, month));
                drawHelper();
              }, sub === matched)))
          : null,
        matched
          ? el('p', { class: 'muted small' }, isActive(matched, month) ? '清單裡已經有，不會重複扣預算。' : '這個訂閱已取消，不計入預算。')
          : segment(TYPES, state.subscriptionType, (value) => {
              state.subscriptionType = value;
              drawHelper();
            }, '扣款方式'),
      ].filter(Boolean);
    }

    const matchedSubscription = (month) => {
      if (editing?.subscriptionId && state.note.trim() === editing.note) {
        return subs.find((s) => s.id === editing.subscriptionId);
      }
      return state.note.trim() ? findSubscription(subs, state.note, month) : undefined;
    };

    page.replaceChildren(
      el('header', { class: 'bar' },
        backButton(() => (editing ? back() : showPicker())),
        el('button', { type: 'button', class: 'category', 'aria-label': `項目：${category.name}，點一下更換`, onclick: showPicker },
          iconTile(category), el('span', {}, category.name)),
        editing ? el('button', { type: 'button', class: 'text-button danger-text', onclick: remove }, '刪除') : ''
      ),
      pad.display,
      el('label', { class: 'date-row' }, dateText, date),
      note,
      helper,
      pad.keypad,
      el('button', { type: 'button', class: 'button primary', onclick: save }, '儲存')
    );
    drawDate();
    drawHelper();
    window.scrollTo(0, 0);
  }

  const chips = (label, items) => el('div', { class: 'chips', role: 'group', 'aria-label': label }, items);
  const chip = (text, onclick, selected = false) =>
    el('button', { type: 'button', class: 'chip', 'aria-pressed': selected ? 'true' : undefined, onclick }, text);

  async function save() {
    if (saving) return;
    const input = { ...state, id: editing?.id };
    const error = validateRecord(input);
    if (error) return toast(error);
    saving = true;
    try {
      await store.saveRecord(input);
    } catch (e) {
      saving = false;
      return toast(e instanceof UserError ? e.message : '沒有存成功，請再試一次');
    }
    requestPersistence();
    toast(editing ? '已更新' : `已記下 ${nameOf(state.categoryId)} ${formatAmount(input.amount)} 元`);
    back();
  }

  async function remove() {
    const month = monthOf(todayKey());
    const sub = subs.find((s) => s.id === editing.subscriptionId);
    const canCancel = sub && !sub.endMonth;
    const answer = await confirmDialog({
      title: '要刪除這筆紀錄嗎？',
      detail: `${formatDate(editing.date)}　${editing.note || nameOf(editing.categoryId)}　${formatAmount(editing.amount)} 元`,
      confirmText: canCancel ? '刪除並取消訂閱' : '刪除',
      cancelText: canCancel ? '返回' : '取消',
      extra: canCancel ? { text: '只刪除這筆紀錄', value: 'record-only' } : undefined,
    });
    if (!answer) return;
    const cancelFrom = canCancel && answer === true ? month : undefined;
    try {
      await store.deleteRecord(editing.id, { cancelFrom });
    } catch {
      return toast('沒有刪除成功，請再試一次');
    }
    toast(cancelFrom ? '已刪除，並取消訂閱' : '已刪除');
    back();
  }

  if (editing) showForm();
  else showPicker();
  return page;
}
