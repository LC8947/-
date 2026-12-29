// 程式進入點：開啟資料庫，並依網址 # 後面的內容切換畫面。

import { openStore } from './db.js';
import { el } from './dom.js';
import { setupOffline } from './offline.js';
import { budgetEditView, budgetView } from './views/budget.js';
import { calendarView } from './views/calendar.js';
import { categoriesView, categoryEditView } from './views/categories.js';
import { addView, editView } from './views/entry.js';
import { homeView } from './views/home.js';
import { recordsView } from './views/records.js';
import { settingsView } from './views/settings.js';
import { subscriptionEditView, subscriptionsView } from './views/subscriptions.js';

const app = document.getElementById('app');
const nav = document.getElementById('nav');
let store;
let renderId = 0;

// 每一頁在瀏覽紀錄裡記住自己是第幾層，用來判斷能不能「返回」
let depth = history.state?.depth ?? 0;
let replacing = false;

/** 讓目前這一頁記住一些狀態（搜尋文字、捲動位置），返回時可以還原 */
const remember = (data) => history.replaceState({ ...history.state, ...data }, '');

function go(hash, { replace = false } = {}) {
  replacing = replace;
  if (replace) location.replace(hash);
  else location.hash = hash;
}

/** 回上一頁；如果是直接打開這一頁，就前往 fallback */
function back(fallback = '#/') {
  if (depth > 0) history.back();
  else go(fallback, { replace: true });
}

/** tab 有值的是主要畫面，會顯示底部選單 */
function match(hash) {
  const [, page = '', param, extra] = hash.split('/');
  switch (page) {
    case 'add': return { view: addView, param };
    case 'edit': return { view: editView, param };
    case 'records': return { view: recordsView, tab: '#/records' };
    case 'calendar': return { view: calendarView, tab: '#/records' };
    case 'budget':
      return param === 'edit' ? { view: budgetEditView, param: extra } : { view: budgetView, tab: '#/budget' };
    case 'subscriptions':
      return param ? { view: subscriptionEditView, param } : { view: subscriptionsView };
    case 'settings': return { view: settingsView, tab: '#/settings' };
    case 'categories':
      return param ? { view: categoryEditView, param } : { view: categoriesView };
    default: return { view: homeView, tab: '#/' };
  }
}

async function render() {
  const current = ++renderId;
  const { view, param, tab } = match(location.hash);
  const page = await view({ store, go, back, remember }, param);
  if (current !== renderId) return; // 已經又換到別頁了
  app.replaceChildren(page);
  nav.hidden = !tab;
  for (const link of nav.children) {
    if (link.getAttribute('href') === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  window.scrollTo(0, history.state?.scrollY ?? 0);
}

function showError(error) {
  console.error(error);
  app.replaceChildren(
    el('div', { class: 'page' },
      el('h1', { class: 'page-title' }, '打不開資料'),
      el('p', {}, '你的紀錄還在。請把 APP 完全關掉，再打開一次。如果正在使用「私密瀏覽」，請改用一般模式。')
    )
  );
}

async function start() {
  try {
    store = await openStore();
    remember({ depth });
    await render();
  } catch (error) {
    return showError(error);
  }
  setupOffline(() => Boolean(match(location.hash).tab));
  window.addEventListener('hashchange', () => {
    if (history.state?.depth === undefined) {
      if (!replacing) depth += 1;
      remember({ depth });
    } else {
      depth = history.state.depth;
    }
    replacing = false;
    render().catch(showError);
  });
  // 隔天再打開 APP 時，更新「今天」。輸入到一半的畫面不動它
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && match(location.hash).tab) {
      render().catch(showError);
    }
  });
}

start();
