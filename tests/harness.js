// 迷你測試工具：test() 登記測試，run() 依序執行並顯示結果。

const tests = [];

export const test = (name, fn) => tests.push({ name, fn });

export function equal(actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`應該是 ${b}\n實際是 ${a}`);
}

export async function run() {
  const list = document.getElementById('results');
  let failed = 0;
  for (const { name, fn } of tests) {
    const item = document.createElement('li');
    try {
      await fn();
      item.className = 'pass';
      item.textContent = `通過　${name}`;
    } catch (error) {
      failed += 1;
      item.className = 'fail';
      item.textContent = `失敗　${name}\n${error.message}`;
    }
    list.append(item);
  }
  const text = failed ? `${failed} 項失敗，共 ${tests.length} 項` : `全部通過，共 ${tests.length} 項`;
  document.getElementById('summary').textContent = text;
  document.title = text;
}
