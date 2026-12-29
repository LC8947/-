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
| `js/categories.js` | 初始項目 |
| `js/icon-library.js`、`js/icons.js` | 圖庫與關鍵字、自動配圖 |
| `js/backup.js`、`js/share.js` | 備份檔的內容與合併、分享或下載 |
| `sw.js`、`js/offline.js` | 離線使用 |
| `tools/update-version.py` | 更新離線檔案清單 |
| `tests/` | 測試 |

## 在電腦上執行

在這個資料夾執行 `python -m http.server 8765`，再打開 <http://localhost:8765>。

## 測試

打開 <http://localhost:8765/tests/index.html>，會顯示每一項通過或失敗。
測試使用獨立的資料庫，不會動到真正的紀錄。

`tests/icons.html` 可以一次看到全部圖示。

## 上傳前

改過任何檔案後，先執行 `python tools/update-version.py`，手機才會換成新版。忘記的話，測試會失敗。

在電腦上（localhost）不會啟用離線功能，要測試時在網址加上 `?offline`。

備份檔含個人消費紀錄，不可放進這個儲存庫。
