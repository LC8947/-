// 紀錄頁的「清單」：依日期列出、搜尋備註，點一筆進入編輯。

import { formatDate, relativeLabel } from '../dates.js';
import { el, segment } from '../dom.js';
import { groupByDate, searchByNote } from '../records.js';
import { dayTotal, rowMaker } from './record-row.js';

/** 清單和行事曆的切換，兩個畫面共用 */
export const modeSwitch = (current, go) =>
  segment([{ value: '#/records', text: '清單' }, { value: '#/calendar', text: '行事曆' }],
    current, (hash) => go(hash, { replace: true }), '顯示方式');

export async function recordsView({ store, go, remember }) {
  const data = await store.loadAll();
  const items = [...data.records, ...data.incomes];

  // 從編輯頁返回時，保留剛才的搜尋文字和捲動位置
  const search = el('input', {
    type: 'search',
    class: 'field',
    placeholder: '搜尋備註',
    'aria-label': '搜尋備註',
    autocomplete: 'off',
    enterkeyhint: 'search',
    value: history.state?.query ?? '',
    oninput: () => update(),
    onkeydown: (e) => {
      if (e.key === 'Enter' && !e.isComposing) search.blur();
    },
  });
  const list = el('div');
  const row = rowMaker(data, (record) => {
    remember({ query: search.value, scrollY: window.scrollY });
    go(`#/edit/${record.id}`);
  });

  function update() {
    const groups = groupByDate(searchByNote(items, search.value));
    if (groups.length === 0) {
      list.replaceChildren(
        el('p', { class: 'muted empty' }, items.length ? '找不到符合的備註' : '還沒有任何紀錄')
      );
      return;
    }
    list.replaceChildren(
      ...groups.map((g) => {
        const label = relativeLabel(g.date);
        return el('section', { class: 'day' },
          el('h2', { class: 'day-head' },
            el('span', {}, formatDate(g.date), label ? el('span', { class: 'tag' }, label) : null),
            dayTotal(g.records)
          ),
          g.records.map(row)
        );
      })
    );
  }
  update();

  return el('div', { class: 'page' }, modeSwitch('#/records', go), search, list);
}
