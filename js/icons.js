// 自行繪製的圖示。規則：48×48 畫布、線寬 2.6、圓頭線條，主體用同色 25% 填色。
// 顏色由外層的 .c-xxx 決定（見 css/style.css）。

const FILL = 'fill="currentColor" fill-opacity=".25"';
const DOT = 'fill="currentColor" stroke="none"';

const ICONS = {
  food: `<path ${FILL} d="M9 25h30a15 15 0 0 1-9 13.7V41H18v-2.3A15 15 0 0 1 9 25z"/>
    <path d="M13 25c1-5 5.5-8 11-8s10 3 11 8M29 17.500 36.500 6M34 20 42.500 9"/>`,
  drink: `<path ${FILL} stroke="none" d="M14.900 26h18.200l-1.600 14a2 2 0 0 1-2 1.800h-11a2 2 0 0 1-2-1.800z"/>
    <path d="M14 18h20l-2.500 22a2 2 0 0 1-2 1.800h-11a2 2 0 0 1-2-1.800zM11.500 18h25M16 18c0-4.500 3.500-7 8-7s8 2.500 8 7M24.500 11l2-6.500H31"/>
    <g ${DOT}><circle cx="20.500" cy="36.500" r="1.800"/><circle cx="26.500" cy="37" r="1.800"/><circle cx="23.500" cy="32" r="1.800"/><circle cx="29" cy="32.500" r="1.800"/></g>`,
  social: `<circle cx="18" cy="16.500" r="5.500"/>
    <path ${FILL} d="M7.500 38c0-6.500 4.500-11 10.500-11s10.500 4.500 10.500 11z"/>
    <path d="M29.500 12.600a4.800 4.800 0 1 1 1.500 9M32 27.500c5 .3 8.500 4.200 8.500 10.500h-6"/>`,
  heart: `<path ${FILL} d="M24 40C12 31.500 7.500 25.500 7.500 18.800 7.500 13.600 11.400 10 16 10c3.400 0 6.300 1.900 8 5 1.700-3.100 4.600-5 8-5 4.600 0 8.500 3.600 8.500 8.800C40.500 25.500 36 31.500 24 40z"/>
    <path d="M13.500 19c0-2.200 1.200-3.600 3-3.900"/>`,
  subscription: `<path ${FILL} d="M8 19v-3a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v3z"/>
    <rect x="8" y="11" width="32" height="30" rx="5"/>
    <path d="M8 19h32M16 7v7M32 7v7M30 28.500a6.200 6.200 0 1 0-1.200 5M30.600 24v4.600H26"/>`,
  income: `<path ${FILL} d="M18 15.500h12c6 5 10 10.500 10 16.500a8.500 8.500 0 0 1-8.500 8.500h-15A8.500 8.500 0 0 1 8 32c0-6 4-11.500 10-16.500z"/>
    <path d="M18 15.500 14.500 8l5.200 1.800L24 7l4.300 2.800L33.500 8 30 15.500M24 22.500v11M18.500 28h11"/>`,
  other: `<rect ${FILL} x="10" y="10" width="12" height="12" rx="3"/>
    <circle cx="32" cy="16" r="6"/><circle cx="16" cy="32" r="6"/>
    <rect ${FILL} x="26" y="26" width="12" height="12" rx="3"/>`,
};

/** 產生一個圖示方塊元素 */
export function iconTile(category) {
  const tile = document.createElement('span');
  tile.className = `tile c-${category.color}`;
  tile.setAttribute('aria-hidden', 'true');
  tile.innerHTML = `<svg viewBox="0 0 48 48">${ICONS[category.icon]}</svg>`;
  return tile;
}
