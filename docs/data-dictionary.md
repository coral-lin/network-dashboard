# 資料字典

## 通用格式與規則

- JSON 欄位使用 `camelCase`；資料庫欄位使用 `snake_case`，對應表見 [資料庫設計](./database-design.md)。
- 時間使用 RFC 3339 / ISO 8601 字串，包含 `Z` 或明確 offset，例如 `2026-10-31T02:00:00Z`；資料庫以 UTC `DATETIME(3)` 儲存，畫面顯示 `Asia/Taipei`。
- 數值不得以 `0` 代替缺失；無值明確使用 `null`。零延遲、零遺失只有在實際量測為零時才可使用。
- 內部資料與公開投影分開；目前正式公開輸出由 Google Apps Script Web App 提供，只列核准的欄位。
- 狀態列舉不一致或無法解析時，前端 Adapter 應拒絕該資料並回報錯誤，不可當作正常。
- 第一階段的 `sourceId` 識別核准的外部公開來源，不代表公司設備；目前完成驗證的是 GitHub Status，RIPE Atlas/氣象識別碼不代表已完成接入。第一階段不得載入或輸出公司內部狀態。
- 下方舊式 `ExternalSource`、`CollectionRun`、`Device`、`MonitoringRecord` 等資料模型屬規劃/參考內容，不代表目前正式公開 JSON，也不據此更改 Google Sheets Schema。

## 正式 Apps Script 公開 JSON（目前契約）

目前 GitHub Pages 唯讀的正式 JSON 根物件包含 `summary`、`sources`、`metrics`、`services`、`incidents`、`incidentUpdates` 六個區塊。本節記錄 RIPE Atlas 指標顯示功能的 V2 公開契約；既有五個區塊維持原欄位，新增的 `metrics` 僅公開核准的 RIPE Atlas 指標欄位。下方規劃中的內部資料模型及舊 FastAPI 草案不代表公開 JSON 欄位。所有時間為 UTC ISO 8601，前端只轉換顯示時區，不改寫原始值。

| 區塊 | 欄位 |
|---|---|
| `summary` | `summaryId`, `generatedAt`, `sourceCount`, `freshSourceCount`, `staleSourceCount`, `failedSourceCount`, `noDataSourceCount`, `healthyServiceCount`, `degradedServiceCount`, `majorIncidentCount`, `overallStatus` |
| `sources[]` | `sourceId`, `sourceName`, `enabled`, `lastAttemptAt`, `lastSuccessAt`, `collectionStatus`, `freshnessStatus`, `externalStatus`, `errorSummary` |
| `sources[].externalStatus` | `indicator`, `description` |
| `metrics` | `status`, `items` |
| `metrics.items[]` | `sourceId`, `metricType`, `subjectId`, `observedAt`, `collectedAt`, `valueNumber`, `unit`, `dataQuality`, `freshnessStatus` |
| `services[]` | `serviceId`, `sourceId`, `externalServiceId`, `serviceName`, `status`, `description`, `updatedAt`, `collectedAt` |
| `incidents[]` | `incidentId`, `sourceId`, `externalIncidentId`, `name`, `shortlink`, `status`, `impact`, `createdAt`, `updatedAt`, `resolvedAt`, `collectedAt` |
| `incidentUpdates[]` | `updateId`, `sourceId`, `incidentId`, `externalUpdateId`, `status`, `body`, `createdAt`, `displayAt`, `collectedAt` |

`summary.overallStatus` 僅接受 `operational`、`degraded`、`major_outage`、`unknown`。

目前正式來源狀態列舉及語意：

- `collectionStatus`：`success`、`failed`、`unknown`，代表最近一次資料收集結果。
- `freshnessStatus`：`fresh`、`stale`、`no_data`、`unknown`，代表資料目前的新鮮程度。

兩者是不同概念，前端依 JSON 原值分別呈現，不互相推論，也不自行重算新鮮度。

GitHub Status `services[].status` 為 `operational`、`degraded_performance`、`partial_outage`、`major_outage`、`under_maintenance`、`unknown`。`updatedAt` 是外部狀態更新時間，`collectedAt` 是本系統收集時間。事件 `status`、`impact` 與是否有 `resolvedAt` 分別呈現；事件更新排序/顯示優先使用 `displayAt`，否則使用 `createdAt`。外部連結只接受 HTTPS。

RIPE Atlas 來源的實際量測透過 `metrics` 區塊公開；目前僅公開核准目標及 `network_latency`、`network_packet_loss` 兩種指標。Open-Meteo 目前仍只有來源收集狀態，尚未公開氣象觀測資料。

資料品質及呈現原則：

- 時間以 UTC 保存；前端顯示時轉為 `Asia/Taipei`，不改寫原始時間。
- 缺少數值使用 `null`，不得以 `0` 代替。
- 收集失敗不代表外部服務故障；`collectionStatus` 與外部 `status`/`externalStatus` 分開。
- `stale` 不得標示為最新；沒有成功收集資料時不得顯示正常。
- `metrics.status`：`available` 代表有可公開指標、`no_data` 代表目前沒有指標資料、`unavailable` 代表指標工作表或讀取流程無法提供資料；這不是 RIPE Atlas 上游服務狀態。
- `metrics.items[].dataQuality`：`valid`、`partial`、`missing`、`invalid`。`partial` 可顯示實際數值但必須標示部分資料；`missing` / `invalid` 的數值必須為 `null`，不得以 0 代替。
- `metrics.items[].freshnessStatus` 沿用 RIPE Atlas 來源的 `sources[].freshnessStatus`，量測新鮮度與資料品質分開顯示。
- 各來源的收集嘗試時間及成功時間分別保存、分別呈現，不以全站時間取代。
- `demo-data.js` 只供測試/展示，不得冒充正式資料。

## 規劃中的資料模型（非目前正式公開 JSON Contract）

**以下各節均為規劃中的資料模型，並非目前正式公開 JSON Contract。**這些設計不代表已部署、已收集或已納入 Google Sheets Schema；尤其 `succeeded`、`never_run` 與 `dataFreshness` 不是目前公開來源 JSON 使用的狀態值/欄位。

### 規劃中的外部來源 `ExternalSource`

此模型描述一個外部公開來源，以及它最近一次收集工作的結果。每個來源分別保存狀態，不能用全站彙總值取代。

| 欄位 | 型別 | Null | 用途/範例 |
|---|---|---:|---|
| `sourceId` | string | 否 | 穩定來源 ID，如 `github-status`、`ripe-atlas`、`public-weather`。 |
| `sourceName` | string | 否 | 顯示名稱，如 `GitHub Status`。 |
| `sourceType` | string enum | 否 | `status_page`、`network_measurement`、`weather`。 |
| `expectedIntervalSeconds` | integer | 否 | Apps Script 預期收集間隔；各來源獨立設定，必須大於 0。 |
| `freshnessThresholdSeconds` | integer | 否 | 可接受資料年齡上限；各來源獨立設定，必須大於 0。 |
| `lastAttemptAt` | RFC3339 string | 是 | 該來源最近一次 Apps Script 收集嘗試時間；從未執行為 `null`。 |
| `lastSuccessAt` | RFC3339 string | 是 | 最近一次完成取得、驗證、去重並成功保存的時間；網頁載入不得更新此欄位。 |
| `collectionStatus` | string enum | 否 | 最新工作結果：`succeeded`、`failed`、`never_run`。無任何執行記錄時為 `never_run`。 |
| `dataFreshness` | string enum | 否 | 顯示時計算的 `fresh`、`stale`、`no_data`；依瀏覽器當下 UTC 時間、本來源 `lastSuccessAt` 與門檻判斷，不作為 Sheets 的固定/持久化欄位。 |
| `errorCode` | string | 是 | 最近一次失敗的安全錯誤代碼，如 `UPSTREAM_TIMEOUT`；成功或從未失敗可為 `null`。 |
| `errorSummary` | string | 是 | 經遮罩的簡短摘要，不含 Token、完整上游 payload、個資或堆疊。 |
| `updatedAt` | RFC3339 string | 否 | 此來源狀態資料最後成功保存的時間，不等同外部資料觀測時間。 |

`lastAttemptAt`、`lastSuccessAt`、`collectionStatus` 與錯誤資訊屬每個來源各自的狀態；`dataFreshness` 為依每來源資料即時計算的顯示狀態，不持久化於 Sheets。`errorCode`/`errorSummary` 描述收集管線錯誤，**不是**上游服務狀態。

### 規劃中的收集執行紀錄 `CollectionRun`

每個來源每次執行一筆紀錄，用於歷史追蹤、去重和更新 `ExternalSource` 的最新狀態。

| 欄位 | 型別 | Null | 用途/範例 |
|---|---|---:|---|
| `runId` | string | 否 | 單次執行唯一識別碼。 |
| `sourceId` | string | 否 | 對應 `ExternalSource.sourceId`。 |
| `startedAt` | RFC3339 string | 否 | Apps Script 開始收集時間。 |
| `finishedAt` | RFC3339 string | 是 | 執行結束時間；中斷/尚未結束時為 `null`。 |
| `result` | string enum | 否 | `succeeded` 或 `failed`；每一筆代表一個來源的完整結果，不混合其他來源。 |
| `recordsReceived` | integer | 否 | 收到的候選紀錄數，非負。 |
| `recordsWritten` | integer | 否 | 通過驗證/去重並保存的紀錄數，非負。 |
| `recordsDeduplicated` | integer | 否 | 因穩定去重鍵而略過的筆數，非負。 |
| `errorCode` | string | 是 | 受控安全錯誤代碼；失敗時可填，成功時為 `null`。 |
| `errorSummary` | string | 是 | 已遮罩的一般錯誤摘要；不含敏感內容。 |

只有當該來源完成取得、驗證、去重及持久化後，執行結果才為 `succeeded`，並更新其 `lastSuccessAt`。任何階段失敗都記錄該次 `failed` 和 `lastAttemptAt`，但保留先前的 `lastSuccessAt`；重新整理網站不會建立收集紀錄。

### 規劃中的資料新鮮度 `dataFreshness`

此 `dataFreshness` 欄位是規劃模型，並非目前正式公開 JSON Contract。正式前端使用上方 `sources[].freshnessStatus`，不依瀏覽器時間自行計算新鮮度。

| 值 | 判斷 | 顯示含義 |
|---|---|---|
| `fresh` | 有 `lastSuccessAt` 且瀏覽器當下 UTC 時間減 `lastSuccessAt` 未超過 `freshnessThresholdSeconds` | 最近成功保存的資料仍在該來源預期時間範圍內。 |
| `stale` | 有 `lastSuccessAt` 但已超過該來源新鮮度門檻 | 保留舊資料以供辨識，但不可標示為最新或正常。 |
| `no_data` | `lastSuccessAt` 為 `null` | 尚無成功保存的資料；服務狀態顯示未知/無資料，不得顯示正常。 |

此規劃模型原先描述以時間門檻計算資料新鮮度；不代表目前 GitHub Pages 的行為。正式 JSON 已提供 `freshnessStatus`，前端依其值呈現。規劃中的 collection 結果與新鮮度仍是不同維度；失敗不證明上游服務故障。

### 規劃中的公開 Dashboard 中繼資料 `PublicDashboardMetadata`

此為規劃中的資料模型，並非目前正式公開 JSON Contract；不代表目前公開輸出包含此獨立中繼資料或改動既有 `summary`。

| 欄位 | 型別 | Null | 用途/範例 |
|---|---|---:|---|
| `generatedAt` | RFC3339 string | 否 | Apps Script/輸出層產生此公開快照的 UTC 時間；不是資料來源成功時間，也不是瀏覽器目前時間。 |
| `sources` | `ExternalSource[]` | 否 | 逐來源狀態；每筆保留獨立嘗試/成功時間、收集結果、新鮮度與安全錯誤摘要。 |

瀏覽器目前時間由前端本機時鐘顯示，每秒更新、使用 `Asia/Taipei`，不需也不應由資料輸出層偽造。所有時間來源須由欄位名稱和介面標籤明確區分。

### Google Sheets 外部指標儲存模型 `ExternalMetrics`（完整內部欄位不公開）

`ExternalMetrics` 是第一階段 RIPE Atlas 的獨立儲存工作表，不屬於原本六張核心工作表 Schema。下列欄位描述工作表內部保存內容；公開 JSON 只輸出上方列出的安全投影，不輸出 `metricId`、`valueText`、`status` 或 `dedupeKey`。

儲存公開來源整理後的觀測值；不保存任意原始 payload。

| 欄位 | 型別 | Null | 用途/範例 |
|---|---|---:|---|
| `metricId` | string | 否 | 本系統穩定紀錄 ID。 |
| `sourceId` | string | 否 | 外部來源 ID；與 `ExternalSource.sourceId` 關聯。 |
| `metricType` | string | 否 | 受控指標種類，如 `service_status`、`network_latency`、`weather_observation`。 |
| `subjectId` | string | 是 | 上游公開服務/測點/氣象站識別碼；沒有對應主體時為 `null`。 |
| `observedAt` | RFC3339 string | 是 | 上游資料代表的觀測時間；上游未提供時 `null`。 |
| `collectedAt` | RFC3339 string | 否 | Apps Script 成功取得此筆資料的時間。 |
| `valueNumber` | number | 是 | 數值指標；狀態型資料使用 `null`。 |
| `valueText` | string | 是 | 文字型指標；數值型資料使用 `null`。 |
| `unit` | string | 是 | `ms`、`celsius` 等單位；無單位時 `null`。 |
| `status` | string | 是 | 經標準化的上游服務/事件狀態；缺少或未能可靠轉換為 `null`/未知，不代表收集狀態。 |
| `dataQuality` | string enum | 否 | `valid`、`partial`、`missing`、`invalid`；只有有效資料參與統計。 |
| `dedupeKey` | string | 否 | 依來源 ID、上游識別碼及觀測時間等建立的穩定去重鍵。 |

`valueNumber` 與 `valueText` 依 `metricType` 擇一；不應直接把上游原始 JSON 放入公開輸出。原有 `Device`、`MonitoringRecord`、`Incident`、`PublicService` 模型及範例維持原定義；這些模型不賦予第一階段收集或輸出內部設備資料的權限。

### 規劃中的設備模型 `Device`

| 欄位 | 型別 | Null | 用途/範例 |
|---|---|---:|---|
| `id` | string | 否 | 對外不透明識別碼，如 `pub_01J...`；不得以內部 IP/主機名充當。 |
| `name` | string | 否 | 已核准公開的顯示名稱，如 `對外網路節點`。 |
| `category` | string enum | 否 | `network`、`server`、`endpoint`、`printer`、`other`。 |
| `status` | string enum | 否 | `normal`、`degraded`、`offline`、`unknown`。 |
| `lastChecked` | RFC3339 string | 是 | 最後成功或失敗檢查時間；未曾檢查時 `null`。 |
| `latencyMs` | number | 是 | 毫秒，非負；無量測為 `null`。 |
| `packetLossPct` | number | 是 | 0–100；未量測為 `null`。 |
| `source` | string | 否 | 白名單來源標籤，如 `展示用模擬資料`；不得含主機/帳號。 |
| `updatedAt` | RFC3339 string | 否 | 此公開投影更新時間。 |

公開 API 不回傳內部設備名稱、IP、SNMP 社群字串、認證資料、監控端點或拓樸。

### 規劃中的監控紀錄 `MonitoringRecord`

| 欄位 | 型別 | Null | 用途/範例 |
|---|---|---:|---|
| `id` | string | 否 | 不透明紀錄識別碼。 |
| `deviceId` | string | 否 | 對應公開設備識別碼。 |
| `timestamp` | RFC3339 string | 否 | 量測/檢查完成時間。 |
| `latencyMs` | number | 是 | 毫秒；未取得時為 `null`，不可偽裝成 0。 |
| `packetLossPct` | number | 是 | 0–100；未取得時為 `null`。 |
| `status` | string enum | 否 | `normal`、`degraded`、`offline`、`unknown`。 |
| `dataQuality` | string enum | 否 | `valid`、`partial`、`missing`、`invalid`。只有 `valid` 才可參與相關統計。 |

API latency 範例：

```json
{
  "id": "sample-01",
  "deviceId": "pub_01J...",
  "timestamp": "2026-10-31T02:00:00Z",
  "latencyMs": null,
  "packetLossPct": null,
  "status": "unknown",
  "dataQuality": "missing"
}
```

### 規劃中的內部異常事件模型 `Incident`

| 欄位 | 型別 | Null | 用途/範例 |
|---|---|---:|---|
| `id` | string | 否 | 不透明事件識別碼。 |
| `category` | string | 否 | `network`、`server`、`mail`、`service` 等受控分類。 |
| `severity` | string enum | 否 | `info`、`warning`、`critical`。 |
| `title` | string | 否 | 已去識別的簡短公開標題。 |
| `description` | string | 否 | 已核准的公開描述；不可含原始日誌、IP 或個資。 |
| `startedAt` | RFC3339 string | 否 | 事件開始時間。 |
| `endedAt` | RFC3339 string | 是 | 恢復時間；仍進行中為 `null`。 |
| `status` | string enum | 否 | 事件狀況：`normal`、`suspected`、`abnormal`、`recovered`、`unknown`。 |
| `lifecycleStatus` | string enum | 否 | 事件生命週期：`open`、`resolved`；與狀況分開，避免把「異常」誤當成是否結案。 |

事件生命週期轉換為 `open → resolved`；狀況欄另外表達 `疑似異常`、`異常`、`恢復` 或 `未知`，不得把未確認狀況標示為已確定異常。相同根因的持續事件維持同一事件 ID，不重複建立告警。

### 規劃中的服務模型 `PublicService`

| 欄位 | 型別 | Null | 用途/範例 |
|---|---|---:|---|
| `id` | string | 否 | 公開服務不透明識別碼。 |
| `name` | string | 否 | 核准公開的服務名稱。 |
| `status` | string enum | 否 | `normal`、`degraded`、`offline`、`unknown`。 |
| `description` | string | 否 | 不含敏感細節的狀態摘要。 |
| `updatedAt` | RFC3339 string | 否 | 狀態資料產生時間。 |
| `source` | string | 否 | 白名單資料來源標籤。 |

### 規劃中的 Summary 與統計

`Summary` 包含 `totalDevices`、`healthyDevices`、`attentionDevices`、`unknownDevices`（非負整數）、`averageLatencyMs`（number 或 null）、`monitoringCoveragePct`（0–100 或 null）及 `updatedAt`。平均延遲只使用有效且非 null 的量測值；無有效樣本時回傳 `null`。Coverage 為區間內有有效檢查的預期檢查數比例；沒有預期樣本時回傳 `null`，不可除以零。

## 資料品質與去重

- 樣本時間必須在查詢範圍內且不得晚於伺服器允許的時鐘偏差。
- 延遲、CPU、記憶體等指標不得為負；百分比必須在 0–100。
- 檢查中斷、部分取得與無法解析各自保留品質狀態；不可自動填 0 或「正常」。
- API 使用 UTC；寫入與統計須明確定義時間區間的左閉右開 `[from, to)`。
- 監控寫入以來源工作執行 ID、設備及檢查時間去重；郵件拒收以 Queue ID、Message-ID/時間組合去重；通知使用事件與通道冪等鍵。
