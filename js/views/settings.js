// 設定頁：資料備份與還原、項目管理的入口。

import { backupFileName, formatDateTime, parseBackup, toCsv, toJson } from '../backup.js';
import { confirmDialog, el, toast } from '../dom.js';
import { UserError } from '../errors.js';
import { formatAmount } from '../records.js';
import { shareOrDownload } from '../share.js';

export async function settingsView({ store, go }) {
  // 先把資料讀好，按下按鈕才能立刻打開分享選單（iPhone 不允許等太久）
  const [data, last] = await Promise.all([store.exportData(), store.lastBackup()]);
  const mine = data.records.length + data.incomes.length;
  const lastText = el('p', { class: 'muted' }, last ? `上次備份：${formatDateTime(new Date(last))}` : '還沒有備份過');
  const restoreBox = el('div', { class: 'stack' });
  let busy = false;

  async function backup() {
    if (busy) return;
    busy = true;
    const now = new Date();
    const files = [
      new File([toJson(data, now)], backupFileName(now, 'json'), { type: 'application/json' }),
      new File([toCsv(data)], backupFileName(now, 'csv'), { type: 'text/csv' }),
    ];
    try {
      const result = await shareOrDownload(files);
      if (result === 'cancelled') return toast('已取消，沒有備份');
      await store.setLastBackup(now.getTime());
      lastText.textContent = `上次備份：${formatDateTime(now)}`;
      toast(result === 'shared' ? '備份完成' : '已下載兩個備份檔');
    } catch {
      toast('備份沒有成功，請再試一次');
    } finally {
      busy = false;
    }
  }

  const picker = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: readFile });
  async function readFile() {
    const [file] = picker.files;
    picker.value = ''; // 讓同一個檔案可以再選一次
    if (!file) return;
    try {
      showRestore(parseBackup(await file.text()));
    } catch (error) {
      restoreBox.replaceChildren(
        el('p', { class: 'notice', role: 'alert' }, error instanceof UserError ? error.message : '讀不到這個檔案，請再試一次'));
    }
  }

  function showRestore(file) {
    const { records, incomes, categories, subscriptions } = file.data;
    const count = (label, n, unit) => el('div', { class: 'line' }, el('span', {}, label), el('span', {}, `${formatAmount(n)} ${unit}`));
    restoreBox.replaceChildren(
      el('h2', {}, '這個備份的內容'),
      el('div', { class: 'lines' },
        el('div', { class: 'line' }, el('span', {}, '備份日期'), el('span', {}, formatDateTime(file.exportedAt))),
        count('支出', records.length, '筆'),
        count('收入', incomes.length, '筆'),
        count('項目', categories.length, '個'),
        count('訂閱費', subscriptions.length, '個')),
      el('p', { class: 'muted small' }, `手機現在有 ${formatAmount(mine)} 筆紀錄。`),
      el('button', { type: 'button', class: 'button primary', onclick: () => restore(file, 'merge') }, '合併'),
      el('p', { class: 'muted small' }, '保留手機的紀錄，加入備份裡有、手機沒有的，不會重複。備份之後才刪掉的紀錄會再出現。'),
      el('button', { type: 'button', class: 'button danger', onclick: () => restore(file, 'replace') }, '取代'),
      el('p', { class: 'muted small' }, '刪掉手機現在的資料，全部換成備份的內容。'),
      el('button', { type: 'button', class: 'button', onclick: () => restoreBox.replaceChildren() }, '取消'));
    restoreBox.scrollIntoView({ block: 'start' });
  }

  async function restore(file, mode) {
    if (busy) return;
    if (mode === 'replace') {
      const yes = await confirmDialog({
        title: '要用備份取代嗎？',
        detail: `手機現在的 ${formatAmount(mine)} 筆紀錄、預算和訂閱費都會刪掉，無法復原。`,
        confirmText: '取代',
      });
      if (!yes) return;
    }
    busy = true;
    try {
      await store.importData(file.data, mode);
    } catch {
      busy = false;
      return toast('沒有還原成功，手機的資料沒有改變');
    }
    toast(mode === 'merge' ? '合併完成' : '已換成備份的內容');
    go('#/');
  }

  return el('div', { class: 'page' },
    el('h1', { class: 'page-title' }, '設定'),
    el('section', { class: 'panel stack' },
      el('h2', {}, '資料備份'),
      lastText,
      el('button', { type: 'button', class: 'button primary', onclick: backup }, '立即備份'),
      el('p', { class: 'muted small' }, '會存兩個檔案：JSON 用來還原，CSV 可以用 Excel 看。請存到 Google Drive 的「記帳_claude」資料夾。'),
      picker,
      el('button', { type: 'button', class: 'button', onclick: () => picker.click() }, '從備份還原'),
      restoreBox),
    el('a', { class: 'link-row', href: '#/categories' }, '項目管理', el('span', { class: 'muted' }, '›'))
  );
}
