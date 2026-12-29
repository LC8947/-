# 記帳

手機優先的記帳網頁 APP。純 HTML、CSS、JavaScript，不需要安裝套件或編譯。
消費紀錄只存在手機的 IndexedDB，不會上傳，也不會出現在這個儲存庫。

## 檔案

| 位置 | 用途 |
|---|---|
| `index.html` | 唯一的頁面 |
| `css/style.css` | 外觀 |
| `js/main.js` | 進入點，切換畫面 |
| `js/views/` | 各個畫面 |
| `js/budget.js` | 預算、收入與每日餐費的公式 |
| `js/subscriptions.js` | 訂閱費清單的規則 |
| `js/records.js`、`js/dates.js` | 紀錄的檢查與搜尋、日期 |
| `js/db.js` | 讀寫資料 |
| `js/categories.js`、`js/icons.js` | 初始項目、圖示 |
| `tests/` | 測試 |

## 在電腦上執行

在這個資料夾執行 `python -m http.server 8765`，再打開 <http://localhost:8765>。

## 測試

打開 <http://localhost:8765/tests/index.html>，會顯示每一項通過或失敗。
測試使用獨立的資料庫，不會動到真正的紀錄。
