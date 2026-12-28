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

/**
 * 確認視窗。預設有「取消」和確認兩個按鈕，按確認回傳 true、取消回傳 false。
 * extra：多一個選項時給 { text, value }，按下回傳 value
 */
export function confirmDialog({ title, detail, confirmText, cancelText = '取消', extra }) {
  return new Promise((resolve) => {
    // 按下按鈕就直接結束，不等瀏覽器的 close 事件，因為它可能延遲
    const finish = (answer) => {
      dialog.close();
      dialog.remove();
      resolve(answer);
    };
    const button = (text, answer, style = '') =>
      el('button', { type: 'button', class: `button ${style}`, onclick: () => finish(answer) }, text);
    const dialog = el('dialog', { 'aria-label': title, oncancel: () => finish(false) },
      el('p', { class: 'dialog-title' }, title),
      el('p', { class: 'muted' }, detail),
      el('div', { class: extra ? 'dialog-buttons stacked' : 'dialog-buttons' },
        extra
          ? [button(confirmText, true, 'danger'), button(extra.text, extra.value), button(cancelText, false)]
          : [button(cancelText, false), button(confirmText, true, 'danger')]
      )
    );
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** 左上角的返回按鈕 */
export const backButton = (onclick) =>
  el('button', { type: 'button', class: 'back', 'aria-label': '返回', onclick }, '‹');

/** 二選一（或多選一）的切換按鈕。options 是 [{ value, text }] */
export function segment(options, selected, onchange, label) {
  return el('div', { class: 'segment', role: 'group', 'aria-label': label },
    options.map(({ value, text }) =>
      el('button', { type: 'button', 'aria-pressed': String(value === selected), onclick: () => value !== selected && onchange(value) }, text)
    )
  );
}
