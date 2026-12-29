// 項目管理：新增、改名、換圖示、排序、隱藏、算不算餐費。

import { SUBSCRIPTION_ID } from '../categories.js';
import { backButton, confirmDialog, el, toast } from '../dom.js';
import { UserError } from '../errors.js';
import { iconTile, lookFor, suggestIcons } from '../icons.js';
import { switchField, textField } from './fields.js';

const errorText = (error) => (error instanceof UserError ? error.message : '沒有存成功，請再試一次');

export async function categoriesView({ store, back, go, remember }) {
  const page = el('div', { class: 'page' });
  const open = (id) => {
    remember({ scrollY: window.scrollY });
    go(`#/categories/${id}`);
  };

  async function draw() {
    const list = await store.listCategories();
    const visible = list.filter((c) => !c.hidden);
    const hidden = list.filter((c) => c.hidden);
    const move = async (category, step) => {
      try {
        await store.moveCategory(category.id, step);
      } catch (error) {
        return toast(errorText(error));
      }
      await draw();
    };
    const item = (c) =>
      el('button', { type: 'button', class: 'row', onclick: () => open(c.id) },
        iconTile(c),
        el('span', { class: 'row-text' },
          el('span', { class: 'row-title' }, c.name),
          c.isMeal ? el('span', { class: 'muted small' }, '算餐費') : null));

    page.replaceChildren(
      el('header', { class: 'bar' }, backButton(() => back('#/settings')), el('h1', {}, '項目管理')),
      el('p', { class: 'muted small' }, '點項目可以修改，用箭頭調整順序。'),
      ...visible.map((c, i) =>
        el('div', { class: 'manage' }, item(c),
          el('button', { type: 'button', class: 'arrow', 'aria-label': `${c.name}往前`, disabled: i === 0, onclick: () => move(c, -1) }, '▲'),
          el('button', { type: 'button', class: 'arrow', 'aria-label': `${c.name}往後`, disabled: i === visible.length - 1, onclick: () => move(c, 1) }, '▼'))),
      el('a', { class: 'button gap-top', href: '#/categories/new' }, '＋ 新增項目'),
      ...(hidden.length ? [el('h2', { class: 'gap-top' }, '已隱藏'), ...hidden.map(item)] : [])
    );
  }
  await draw();
  return page;
}

export async function categoryEditView({ store, back, go }, id) {
  const { categories, records } = await store.loadAll();
  const editing = id === 'new' ? null : categories.find((c) => c.id === id);
  if (id !== 'new' && !editing) {
    go('#/categories', { replace: true });
    return el('div');
  }
  const isSubscription = id === SUBSCRIPTION_ID;
  const isUsed = records.some((r) => r.categoryId === id);
  const state = {
    name: editing?.name ?? '',
    isMeal: editing?.isMeal ?? false,
    icon: editing?.icon ?? null,
    picked: Boolean(editing), // 自己選過圖示之後，改名稱就不再自動更換
  };
  let saving = false;

  const preview = el('div', { class: 'preview' });
  const icons = el('div', { class: 'icons', role: 'group', 'aria-label': '圖示' });
  function draw() {
    const { best, options } = suggestIcons(state.name);
    if (!state.picked) state.icon = best;
    const look = (icon) => ({ name: state.name, ...lookFor(icon, state.name) });
    preview.replaceChildren(iconTile(look(state.icon)));

    // 目前的圖示放第一個，最後一個是「名稱第一個字」
    const choices = state.icon ? [...new Set([state.icon, ...options])].slice(0, 7) : options;
    icons.replaceChildren(
      ...(state.name.trim() ? [...choices, null] : []).map((icon, i) =>
        el('button', {
          type: 'button', 'aria-pressed': String(icon === state.icon), 'aria-label': icon ? `圖示 ${i + 1}` : '用第一個字',
          onclick: () => {
            state.icon = icon;
            state.picked = true;
            draw();
          },
        }, iconTile(look(icon)))));
  }

  const name = textField({
    value: state.name, placeholder: '項目名稱，例如：電影', label: '項目名稱',
    oninput: (text) => {
      state.name = text;
      draw();
    },
  });
  name.maxLength = 12;
  draw();

  /** 執行後回上一頁；失敗時留在這一頁 */
  async function run(action, message) {
    if (saving) return;
    saving = true;
    try {
      await action();
    } catch (error) {
      saving = false;
      return toast(errorText(error));
    }
    toast(message);
    back('#/categories');
  }

  const save = () => {
    if (!state.name.trim()) return toast('請輸入項目名稱');
    return run(
      () => store.saveCategory({ id: editing?.id, name: state.name, isMeal: state.isMeal, ...lookFor(state.icon, state.name) }),
      editing ? '已更新' : `已新增「${state.name.trim()}」`);
  };
  const remove = async () => {
    const yes = await confirmDialog({
      title: `要刪除「${editing.name}」嗎？`, detail: '這個項目還沒有任何紀錄，可以直接刪除。', confirmText: '刪除',
    });
    if (yes) await run(() => store.deleteCategory(id), '已刪除');
  };

  return el('div', { class: 'page entry' },
    el('header', { class: 'bar' },
      backButton(() => back('#/categories')),
      el('h1', { class: 'grow' }, editing ? '修改項目' : '新增項目'),
      editing && !isUsed && !isSubscription
        ? el('button', { type: 'button', class: 'text-button danger-text', onclick: remove }, '刪除') : null),
    preview,
    name,
    icons,
    isSubscription ? null : switchField('算餐費', state.isMeal, (on) => (state.isMeal = on)).row,
    isSubscription ? null : el('p', { class: 'muted small' }, '開啟後，花費會從「今天還可以花的餐費」扣掉。'),
    el('div', { class: 'stack push' },
      editing
        ? el('button', {
            type: 'button', class: 'button',
            onclick: () => run(() => store.hideCategory(id, !editing.hidden), editing.hidden ? '已重新顯示' : '已隱藏，之前的紀錄都還在'),
          }, editing.hidden ? '重新顯示這個項目' : '隱藏這個項目')
        : null,
      el('button', { type: 'button', class: 'button primary', onclick: save }, '儲存'))
  );
}
