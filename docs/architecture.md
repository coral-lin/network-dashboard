# 系統架構

## 範圍與原則

本專案分為兩個相互隔離的階段。第一階段是 GitHub Pages 公開資料 Dashboard，只展示核准的外部公開資料，不展示公司內部設備的真實狀態。GitHub Status 是目前已接入並經正式輸出驗證的來源；RIPE Atlas 與公開氣象資料仍屬後續來源，不據此宣稱已完成正式收集或驗證。第二階段另開獨立專案，複製第一階段可重用的程式碼，再依公司實際環境建置內部監控；第二階段的資料絕不傳至第一階段公開網站。

設計原則：

1. 第一階段的 Apps Script 收集工作依排程執行，不依賴使用者開啟 GitHub Pages。
2. 資料收集頻率與網頁讀取頻率分開設定；各公開來源分別記錄收集時間、結果與新鮮度。
3. Google Sheets 僅保存第一階段外部公開資料，不公開整份試算表，也不作為第二階段內部資料庫。
4. GitHub Pages 只讀取核准公開輸出，不直連上游來源、不寫入 Sheets、不放置憑證。
5. 收集狀態與外部服務狀態分離；無資料、過期或收集失敗均不得顯示成正常。
6. 第二階段另建內部專案；內部 Dashboard、FastAPI、MariaDB 及設備監控限內網/VPN。
7. 所有保存與交換的時間使用 UTC；第一階段首頁顯示時使用 `Asia/Taipei`。

## 信任邊界及資料流

```text
┌──────────────────────── 第一階段：公開資料 ──────────────────────────┐
│ GitHub Status API（已接入）│ RIPE Atlas/氣象（後續規劃）              │
│          └──────────────┬──────────────┘                              │
│                         ▼                                             │
│ Google Apps Script：定時收集 → 整理/驗證/去重 → 記錄執行結果         │
│                         │                                             │
│                         ▼                                             │
│ Google Sheets：非公開保存外部資料與歷史紀錄                           │
│                         │                                             │
│                         ▼                                             │
│ Google Apps Script Web App：公開唯讀 JSON（正式使用）                │
│                         │ 核准的唯讀公開資料                          │
│                         ▼                                             │
│ GitHub Pages：讀取五區塊 JSON，顯示來源、服務與事件                   │
└──────────────────────────────────────────────────────────────────────┘

       ║ 階段／專案／資料完全隔離；不得傳送公司內部狀態 ║

┌──────────────────── 第二階段：獨立公司內部專案 ──────────────────────┐
│ 公司設備 → Ubuntu VM 監控服務 → FastAPI → 獨立 MariaDB                │
│                                        │                               │
│                                        ▼                               │
│                         內部 Dashboard（公司內網或 VPN）               │
│ 不使用 Google Sheets；不將內部資料傳送至公開網站                      │
└──────────────────────────────────────────────────────────────────────┘
```

目前採用的正式資料流程為公開來源 → Google Apps Script 定時收集 → Google Sheets 保存歷史資料 → Google Apps Script Web App 公開唯讀 JSON → GitHub Pages 讀取及顯示。這項架構選擇不代表每個規劃來源均已完成收集或正式環境驗證；目前完成並驗證的來源範圍以 GitHub Status 為限。公開輸出只提供核准欄位，不公開整份 Google Sheets。

第二階段是另開的內部專案，依核准的公司網路設計透過內網或 VPN 存取；管理 API、MariaDB、監控工作及設備介面不得直接暴露公網。不得修改防火牆以讓 GitHub Pages 讀取內網。

### 資料分級及存取

| 資料 | 第一階段公開頁/輸出 | 第一階段 Sheets | 第二階段內部系統 |
|---|---:|---:|---:|
| 經核准的外部公開資料（目前已驗證 GitHub Status；RIPE Atlas/氣象仍待後續接入及驗證） | 僅限已核准欄位 | 保存外部公開來源資料 | 不因第一階段而自動匯入 |
| 第一階段收集執行及來源狀態 | 可公開安全摘要 | 完整收集執行紀錄 | 無關 |
| 公司內部 IP、主機名稱、拓樸及設備真實狀態 | 不可 | 不可 | 僅授權內部監控服務/管理者 |
| 公司郵件紀錄、帳號及內部設定 | 不可 | 不可 | 依核准職務、最小化保存 |
| 密碼、Token、工作階段及秘密金鑰 | 不可 | 不可 | 僅受保護的伺服器端設定來源 |

第一階段公開輸出採明確欄位白名單，而不是公開整份 Sheets。第二階段資料只能留在內網系統。

## 模組與責任

### 第一階段瀏覽器

| 模組 | 檔案 | 責任 |
|---|---|---|
| 品牌資產 | `assets/logo.png`、`assets/logo-original.png` | 使用透明版本呈現使用者提供的 Logo，原始圖片保持不變。 |
| 啟動與事件綁定 | `script.js` | 載入核准公開 JSON、處理讀取錯誤及依設定定時重讀。 |
| 模擬資料來源（測試用途） | `js/data/demo-data.js` | 留供開發測試；正式啟動流程不匯入，也不作錯誤回退。 |
| 資料服務 | `js/services/dashboard-service.js` | 只讀取設定的 HTTPS 公開 JSON，並交由 Adapter 驗證。 |
| 公開資料 Adapter | `js/services/github-status-adapter.js` | 驗證及轉換正式五區塊 JSON，保留 unknown/null 語意並排序事件。 |
| 畫面元件 | `js/components/render-dashboard.js` | 使用 DOM API 呈現標準資料及 Asia/Taipei 時間；不發出網路請求。 |
| 靜態樣式 | `styles.css` | 色彩、版面及響應式樣式。 |

目前資料服務介面為 `createPublicJsonDataSource(url)` 及 `loadDashboardData(dataSource)`：

- `createPublicJsonDataSource(url)` 接受公開 JSON URL 字串，回傳含 `label` 及非同步 `load()` 的資料來源物件。URL 必須是有效絕對網址且不得含帳密；正式網路 URL 須使用 HTTPS，僅允許 localhost 開發時使用 HTTP。`load()` 以 GET 讀取 JSON，使用 10 秒逾時，不帶 credentials、不使用快取；HTTP 非成功回應、格式錯誤或逾時會拒絕並回報錯誤。
- `loadDashboardData(dataSource)` 接受具有 `load()` 函式的資料來源物件，等待其 payload、呼叫 `normalizePublicData()` 驗證/轉換，回傳六個正規化資料區塊及 `sourceLabel`。來源缺少 `load()`、讀取失敗或契約驗證失敗均會拒絕，不會改用模擬資料。

頁面文字使用 `textContent` 等安全 DOM API 建立，避免把外部資料當作 HTML 執行。

### 第一階段正式收集及公開輸出

| 元件 | 職責 |
|---|---|
| Apps Script 排程 | 後端依排程收集及保存外部資料；網站讀取不觸發資料收集。 |
| Google Sheets | 作為非公開資料保存層，不對 GitHub Pages 開放。 |
| Google Apps Script Web App | 正式提供唯讀 JSON；根層五區塊及欄位見[資料字典](./data-dictionary.md#正式-apps-script-公開-json-目前契約)。 |
| GitHub Pages | 以 `public-data-config.js` 的 URL 讀取核准 JSON；不直連上游、不讀寫 Sheets、不含憑證。前端讀取每 5 分鐘設定，與 Apps Script 收集排程分離。 |

目前公開輸出含來源狀態以及 GitHub Status services/incidents/updates。JSON 沒有 RIPE Atlas 或氣象量測記錄區塊；前端不得用來源狀態代替量測資料或新增圖表。

需區分以下完成狀態：

- **架構已確認：**正式流程使用 Apps Script Web App 唯讀 JSON，不採用靜態 JSON 檔案作為正式輸出方式。
- **前端已實作：**GitHub Pages 讀取設定 URL，依五區塊契約驗證及呈現資料。
- **正式環境已驗證：**目前僅確認 GitHub Status 資料流程；不可將此驗證擴大解讀為 RIPE Atlas、氣象或所有來源均已完成。

### 第二階段內部伺服器端模組（獨立專案，尚未實作）

| 模組 | 責任/介面 |
|---|---|
| FastAPI 路由 | 提供第二階段內部 Dashboard 所需的唯讀/管理 API；僅限公司內網/VPN。新專案實作前需核准內部 API 契約；不得沿用既有公開路由傳送內部資料。 |
| 認證/授權 | 驗證身分、工作階段與角色權限；每個管理端點都執行伺服器端授權。 |
| 設備目錄 | 管理公司設備的內部識別、類別及監控政策；此目錄與任何公開站完全隔離。 |
| 監控排程器 | 限制併發、逾時、頻率及重試；每個工作具可追蹤執行識別碼。 |
| 監控 Adapter | 分別實作 Ping、主機資源、郵件記錄等來源；輸出標準化紀錄，不執行未核准的設備變更。 |
| 事件/告警服務 | 以去重鍵維持事件生命週期；通知使用冪等鍵及速率限制。 |
| Repository | 唯一資料庫存取界面，使用參數化 SQL 與交易，不讓路由拼接 SQL。 |
| 內部唯讀查詢服務 | 依第二階段 Dashboard 權限回傳必要內部狀態；沒有對第一階段公開網站的資料輸出路徑。 |
| 稽核/健康檢查 | 記錄管理異動與工作結果；健康端點不洩露內部環境細節。 |

事件資料將狀況（`normal`、`suspected`、`abnormal`、`recovered`、`unknown`）與生命週期（`open`、`resolved`）分開保存，避免將「異常」與「是否結案」混為一談。

## 首頁時間、收集時間及資料新鮮度

- **目前時間**：由瀏覽器時鐘每秒更新日期與時間，明確標示 `Asia/Taipei`。它只代表顯示端目前時間，不可當作收集或資料更新時間。
- **摘要產生時間**：顯示後端 `summary.generatedAt`，不使用頁面載入或瀏覽器目前時間代替。
- **上次成功收集時間**：顯示後端逐來源 UTC `lastSuccessAt`。網頁載入/重新整理不得改寫該時間；若 Apps Script 尚未成功收集則為 `null`。
- **上次嘗試時間**：每個來源獨立記錄 UTC `lastAttemptAt`，該來源的失敗不可被其他來源成功時間掩蓋。
- **最新收集結果**：每個來源使用公開契約 `collectionStatus`（`success`、`failed`、`unknown`）；錯誤摘要僅照契約以文字呈現。
- **資料新鮮度**：前端依公開契約 `freshnessStatus`（`fresh`、`stale`、`no_data`、`unknown`）呈現，不以瀏覽器時間自行重算或覆寫。最近收集失敗與資料新鮮度為兩個維度，可同時顯示 `failed` 與 `fresh`/`stale`。
- 外部服務狀態（例如 GitHub Status 的服務/事件狀況）與本系統的收集結果、新鮮度完全分開；收集失敗不是上游故障，無資料/過期資料不能視為正常。
- 全站資料輸出產生時間、瀏覽器目前時間及每個來源的 `lastSuccessAt` 是不同時間欄位，不可互相替代。各來源狀態應一併呈現，沒有單一「全站成功時間」可以掩蓋失敗來源。

`demo-data.js` 保留作展示/測試用途，正式啟動流程不載入它。其模擬時間不能作為摘要時間或來源成功時間。

## 部署與擴充

第一階段正式資料流程為外部公開來源 → Apps Script 定時收集 → Google Sheets → Google Apps Script Web App 唯讀 JSON → GitHub Pages 定時讀取。Apps Script 收集排程與網頁輪詢頻率分別設定。

目前 `createPublicJsonDataSource()` 讀取正式 Apps Script JSON。文件中的 FastAPI `/api/v1/public/...` 是另一份尚未實作的 API 草案，不是目前 Pages 的資料契約；兩者不可混用。

第二階段另開獨立專案，複製第一階段可重用的畫面/通用元件後依公司環境修改，流程為公司設備 → Ubuntu VM 監控服務 → FastAPI → 獨立 MariaDB → 內部 Dashboard。第二階段不使用 Sheets，不把內部真實設備、IP、主機名稱、拓樸或郵件紀錄送到公開網站；管理面只限公司內網或 VPN。

正式 Apps Script 公開 JSON 契約已由五區塊結構定義。未來若要公開新增來源的量測資料，須先確認並核准後端資料模型及契約變更，再增加對應 Adapter/呈現；在此之前不可自行假設欄位或要求頁面直接呼叫上游 API。具體步驟見 [部署指南](./deployment-guide.md) 與 [開發路線圖](./development-roadmap.md)。

第一階段新增外部資料欄位時更新來源/收集/輸出資料字典、輸出契約與驗收；第二階段內部模型及 Migration 僅在獨立專案演進，不將其內部資料模型自動納入第一階段契約。

## 架構風險與控制

| 可能造成重構的風險 | 現在的控制 |
|---|---|
| 模擬設備畫面被誤認為正式資料 | `demo-data.js` 留作展示測試，正式啟動流程不匯入，也不作錯誤回退。 |
| 網頁端時間冒充收集時間 | 瀏覽器時鐘只顯示目前時間；摘要、服務、來源及事件時間分別使用後端欄位。 |
| 一個彙總時間掩蓋來源失敗 | 每來源維護嘗試/成功時間、收集結果及資料新鮮度；分別呈現，不以其他來源成功值補位。 |
| 公開唯讀 JSON 的授權/暴露風險 | 目前使用 GAS Web App；持續核對公開輸出欄位白名單及資料內容。 |
| 公開資料洩漏 | Apps Script/Sheets 到輸出的白名單投影；禁止公開整份 Sheets 或任何公司內部資料。 |
| Pages 誤直接呼叫上游或內網 | 第一階段資料只能經核准輸出層；Pages 不連上游、Sheets 或內網。 |
| 階段間資料或功能耦合 | 第二階段另開專案並只複用程式碼；不共用 Sheets、不將內部資料送公開端。 |
| FastAPI 草案被誤認為目前資料來源 | `api-contract.md` 是未來 FastAPI 草案；目前 GitHub Pages 讀取 Apps Script Web App JSON，兩者不可混用。 |
| 單檔案過大 | 依來源、服務、元件切出少量明確模組；不引入大型框架。 |
| 資料與歷史統計互相覆蓋 | 設備目錄和不可變監控紀錄分表；彙整資料保留時間區間。 |
| 重複告警/寫入 | 唯一限制、冪等鍵及事件去重鍵。 |
| 直接修改 DB 導致環境不一致 | 所有正式 Schema 變更用版本化 Migration。 |
| 不明確的品牌名稱 | 使用者 Logo 已加入；正式系統名稱待確認，暫用描述性名稱。 |

## 目前驗收界線

目前前端使用正式五區塊公開 JSON、分別呈現後端摘要/來源/服務/事件狀態與時間；公開契約尚無 RIPE Atlas 或氣象量測記錄，故未提供對應圖表。前端測試結果以本次更新報告為準；正式 Apps Script/GitHub Pages 部署環境未因本次本機修改而變更。第二階段 FastAPI、MariaDB、登入/權限、內網監控與通知仍未實作。參見 [開發路線圖](./development-roadmap.md)。
