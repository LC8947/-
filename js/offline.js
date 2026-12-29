// 離線使用：登記 sw.js，並在打開 APP 時換上已經下載好的新版。

/** canReload：現在重新整理會不會打斷輸入 */
export async function setupOffline(canReload) {
  const worker = navigator.serviceWorker;
  // 在電腦上開發時不啟用，避免看到舊檔案；網址加 ?offline 可以測試
  const developing = location.hostname === 'localhost' && !location.search.includes('offline');
  if (!worker || developing) return;
  try {
    const registration = await worker.register('sw.js');
    if (registration.waiting && worker.controller && canReload()) {
      worker.addEventListener('controllerchange', () => location.reload(), { once: true });
      registration.waiting.postMessage('activate');
    }
  } catch (error) {
    console.warn('離線功能沒有啟用', error); // 不影響記帳
  }
}
