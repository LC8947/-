// 紀錄頁：依日期列出、搜尋備註，點一筆進入編輯。

import { el } from '../dom.js';
import { formatDate, relativeLabel } from '../dates.js';
import { formatAmount, groupByDate, searchByNote } from '../records.js';
import { recordRow } from './record-row.js';

export async function recordsView({ store, go }) {
  const [categories, all] = await Promise.all([store.listCategories(), store.listRecords()]);
  const byId = new Map(categories.map((c) => [c.id, c]));

  // 從編輯頁返回時，保留剛才的搜尋文字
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

  const open = (record) => {
    history.replaceState({ query: search.value, scrollY: window.scrollY }, '');
    go(`#/edit/${record.id}`);
  };

  function update() {
    const groups = groupByDate(searchByNote(all, search.value));
    if (groups.length === 0) {
      list.replaceChildren(
        el('p', { class: 'muted empty' }, all.length ? '找不到符合的備註' : '還沒有任何紀錄')
      );
      return;
    }
    list.replaceChildren(
      ...groups.map((g) => {
        const label = relativeLabel(g.date);
        return el('section', { class: 'day' },
          el('h2', { class: 'day-head' },
            el('span', {}, formatDate(g.date), label ? el('span', { class: 'tag' }, label) : null),
            el('span', {}, formatAmount(g.total))
          ),
          g.records.map((r) => recordRow(r, byId.get(r.categoryId), open))
        );
      })
    );
  }
  update();

  return el('div', { class: 'page' }, el('h1', { class: 'page-title' }, '紀錄'), search, list);
}
