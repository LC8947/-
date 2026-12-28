// 建立畫面元素的小工具。文字一律用 textContent 放入，備註裡有特殊符號也安全。

/** el('div', { class: 'row', onclick: fn }, '文字', 子元素) */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'value') node.value = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined));
  return node;
}

let toastTimer;
/** 畫面下方的短暫提示 */
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2200);
}

/** 確認視窗，按下確認回傳 true */
export function confirmDialog({ title, detail, confirmText }) {
  return new Promise((resolve) => {
    // 按下按鈕就直接結束，不等瀏覽器的 close 事件，因為它可能延遲
    const finish = (answer) => {
      dialog.close();
      dialog.remove();
      resolve(answer);
    };
    const dialog = el('dialog', { 'aria-label': title, oncancel: () => finish(false) },
      el('p', { class: 'dialog-title' }, title),
      el('p', { class: 'muted' }, detail),
      el('div', { class: 'dialog-buttons' },
        el('button', { type: 'button', class: 'button', onclick: () => finish(false) }, '取消'),
        el('button', { type: 'button', class: 'button danger', onclick: () => finish(true) }, confirmText)
      )
    );
    document.body.append(dialog);
    dialog.showModal();
  });
}
