// 把檔案交給手機的分享選單；不支援或失敗時改成下載。

/** 回傳 'shared'、'downloaded'，或使用者取消時的 'cancelled' */
export async function shareOrDownload(files, { nav = navigator, download = downloadFile } = {}) {
  if (nav.canShare?.({ files })) {
    try {
      await nav.share({ files });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
      // 有些瀏覽器說可以分享，實際上卻不行，這時改用下載
    }
  }
  files.forEach(download);
  return 'downloaded';
}

function downloadFile(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
