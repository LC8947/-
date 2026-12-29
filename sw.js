// 離線使用。第一次打開時把整個 APP 存進手機，之後直接從手機讀取。
//
// VERSION 和 FILES 由 tools/update-version.py 產生，改過任何檔案後都要執行一次。
// 新版會先下載到旁邊，全部檔案都正確才會啟用，所以不會新舊混用。

const VERSION = '84f1e5006fca214d';
const FILES = [
  'css/style.css',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'index.html',
  'js/backup.js',
  'js/budget.js',
  'js/categories.js',
  'js/dates.js',
  'js/db.js',
  'js/dom.js',
  'js/errors.js',
  'js/icon-library.js',
  'js/icons.js',
  'js/main.js',
  'js/offline.js',
  'js/records.js',
  'js/share.js',
  'js/subscriptions.js',
  'js/views/amount-pad.js',
  'js/views/budget.js',
  'js/views/calendar.js',
  'js/views/categories.js',
  'js/views/entry.js',
  'js/views/fields.js',
  'js/views/home.js',
  'js/views/income.js',
  'js/views/record-row.js',
  'js/views/records.js',
  'js/views/settings.js',
  'js/views/subscriptions.js',
  'manifest.webmanifest',
];

const PREFIX = 'ledger-app-';
const CACHE = PREFIX + VERSION;

/** 全部檔案內容的指紋。忽略換行符號的差異 */
async function fingerprint(files) {
  const encoder = new TextEncoder();
  const parts = files.flatMap(({ name, bytes }) => [encoder.encode(`${name}\n`), bytes.filter((b) => b !== 13)]);
  const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
  return [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function download() {
  const responses = await Promise.all(FILES.map((name) => fetch(name, { cache: 'reload' })));
  if (responses.some((r) => !r.ok)) throw new Error('有檔案下載失敗');
  const files = await Promise.all(
    responses.map(async (r, i) => ({ name: FILES[i], bytes: new Uint8Array(await r.clone().arrayBuffer()) }))
  );
  // 網站剛更新時可能新舊檔案混在一起，這次先放棄，下次打開再試
  if ((await fingerprint(files)) !== VERSION) throw new Error('網站還在更新');
  const cache = await caches.open(CACHE);
  await Promise.all(responses.map((r, i) => cache.put(FILES[i], r)));
}

self.addEventListener('install', (event) => event.waitUntil(download()));

self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  )
);

self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const root = new URL('./', self.location).pathname;
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(root)) return;
  const name = url.pathname.slice(root.length) || 'index.html';
  if (FILES.includes(name)) event.respondWith(respond(event, name));
});

async function respond(event, name) {
  // 測試頁要測網站上最新的檔案，不用手機裡存的
  const client = event.clientId ? await self.clients.get(event.clientId) : null;
  if (client && new URL(client.url).pathname.includes('/tests/')) return fetch(event.request);
  const cache = await caches.open(CACHE);
  return (await cache.match(name)) ?? fetch(event.request);
}
