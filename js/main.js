// 程式進入點：開啟資料庫，並依網址 # 後面的內容切換畫面。

import { openStore } from './db.js';
import { el } from './dom.js';
import { entryView } from './views/entry.js';
import { homeView } from './views/home.js';
import { recordsView } from './views/records.js';

const app = document.getElementById('app');
const nav = document.getElementById('nav');
let store;
let visited = 0; // 在 APP 內換過幾次頁，用來判斷能不能「返回」
let renderId = 0;

function go(hash, { replace = false } = {}) {
  if (replace) location.replace(hash);
  else location.hash = hash;
}

function back() {
  if (visited > 1) history.back();
  else go('#/', { replace: true });
}

function match(hash) {
  const [, page = '', id] = hash.split('/');
  if (page === 'add') return { view: entryView };
  if (page === 'edit' && id) return { view: entryView, param: id };
  if (page === 'records') return { view: recordsView, tab: '#/records' };
  return { view: homeView, tab: '#/' };
}

async function render() {
  const current = ++renderId;
  const { view, param, tab } = match(location.hash);
  const page = await view({ store, go, back }, param);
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
      el('p', {}, '請關掉 APP 再打開一次。如果正在使用「私密瀏覽」，請改用一般模式。')
    )
  );
}

async function start() {
  try {
    store = await openStore();
    visited = 1;
    await render();
  } catch (error) {
    return showError(error);
  }
  window.addEventListener('hashchange', () => {
    visited += 1;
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
