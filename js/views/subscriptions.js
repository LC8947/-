// 訂閱費清單：查看、新增、修改、取消訂閱。

import { monthOf, todayKey } from '../dates.js';
import { backButton, confirmDialog, el, segment, toast } from '../dom.js';
import { formatAmount, MAX_NOTE_LENGTH } from '../records.js';
import {
  cancelSubscription, createSubscription, findSubscription, priceIn, setPrice, subscriptionLines,
} from '../subscriptions.js';
import { amountPad } from './amount-pad.js';

export const TYPES = [{ value: 'monthly', text: '每月' }, { value: 'once', text: '單次' }];
const typeText = (type) => TYPES.find((t) => t.value === type).text;

export async function subscriptionsView({ store, back, go }) {
  const { subs, records } = await store.loadAll();
  const lines = subscriptionLines(subs, records, monthOf(todayKey()));
  const total = lines.reduce((sum, l) => sum + l.amount, 0);

  return el('div', { class: 'page' },
    el('header', { class: 'bar' }, backButton(() => back('#/budget')), el('h1', {}, '訂閱費清單')),
    el('p', { class: 'muted' }, `這個月共 ${formatAmount(total)} 元，已經從預算扣掉。`),
    el('div', { class: 'gap-top' },
      lines.length
        ? lines.map(({ sub, record, amount }) =>
            el('button', { type: 'button', class: 'row', onclick: () => go(`#/subscriptions/${sub.id}`) },
              el('span', { class: 'row-text' },
                el('span', { class: 'row-title' }, sub.name),
                el('span', { class: 'muted small' }, `${typeText(sub.type)}・${record ? '這個月已記帳' : '這個月還沒記帳'}`)
              ),
              el('span', { class: 'row-amount' }, formatAmount(amount))
            ))
        : el('p', { class: 'muted empty' }, '還沒有訂閱')
    ),
    el('a', { class: 'button gap-top', href: '#/subscriptions/new' }, '＋ 新增訂閱')
  );
}

export async function subscriptionEditView({ store, back, go }, id) {
  const month = monthOf(todayKey());
  const { subs, records } = await store.loadAll();
  const editing = id === 'new' ? null : subs.find((s) => s.id === id);
  if (id !== 'new' && !editing) {
    go('#/subscriptions', { replace: true });
    return el('div');
  }
  const paid = editing && records.find((r) => r.subscriptionId === id && monthOf(r.date) === month);
  // 已經跨月的每月訂閱不能改成單次，不然過去月份的金額會跟著變
  const canChangeType = !editing || editing.startMonth === month;
  let type = editing?.type ?? 'monthly';

  const pad = amountPad(editing ? priceIn(editing, month) : 0);
  const name = el('input', {
    type: 'text', class: 'field', placeholder: '訂閱的名稱', 'aria-label': '訂閱的名稱',
    maxlength: MAX_NOTE_LENGTH, autocomplete: 'off', enterkeyhint: 'done', value: editing?.name ?? '',
    onkeydown: (e) => {
      if (e.key === 'Enter' && !e.isComposing) name.blur();
    },
  });
  const typeBox = el('div');
  const drawType = () =>
    typeBox.replaceChildren(
      canChangeType
        ? segment(TYPES, type, (value) => { type = value; drawType(); }, '扣款方式')
        : el('p', { class: 'muted' }, '每月扣款')
    );
  drawType();

  const saveAndBack = async (sub, message) => {
    try {
      await store.saveSubscription(sub);
    } catch {
      return toast('沒有存成功，請再試一次');
    }
    toast(message);
    back('#/subscriptions');
  };

  const save = () => {
    const newName = name.value.trim();
    if (!newName) return toast('請輸入訂閱的名稱');
    if (pad.get() <= 0) return toast('請輸入金額');
    if (findSubscription(subs.filter((s) => s.id !== editing?.id), newName, month)) {
      return toast(`清單裡已經有「${newName}」了`);
    }
    if (!editing) {
      return saveAndBack(createSubscription({
        id: crypto.randomUUID(), name: newName, amount: pad.get(), type, month, now: Date.now(),
      }), '已加入清單');
    }
    const priced = pad.get() === priceIn(editing, month) ? editing : setPrice(editing, month, pad.get());
    return saveAndBack({ ...priced, name: newName, type }, '已更新');
  };

  const cancel = async () => {
    const yes = await confirmDialog({
      title: `要取消訂閱「${editing.name}」嗎？`,
      detail: '從這個月起立刻不算進預算，過去的月份不變。已經記的帳會留在紀錄裡。',
      confirmText: '取消訂閱',
      cancelText: '返回',
    });
    if (yes) await saveAndBack(cancelSubscription(editing, month), '已取消訂閱');
  };

  return el('div', { class: 'page entry' },
    el('header', { class: 'bar' },
      backButton(() => back('#/subscriptions')),
      el('h1', { class: 'grow' }, editing ? '修改訂閱' : '新增訂閱'),
      editing ? el('button', { type: 'button', class: 'text-button danger-text', onclick: cancel }, '取消訂閱') : null
    ),
    pad.display,
    name,
    typeBox,
    paid ? el('p', { class: 'muted small' }, `這個月已記帳 ${formatAmount(paid.amount)} 元，以實際記帳的金額計算。`) : null,
    pad.keypad,
    el('button', { type: 'button', class: 'button primary', onclick: save }, '儲存')
  );
}
