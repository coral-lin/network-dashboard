# API 契約（v1）

此文件為未來 FastAPI 的實作契約，不表示 API 已存在，也不是目前 GitHub Pages 使用的 Apps Script 公開 JSON 契約。公開頁目前讀取的五個 JSON 區塊及欄位以[資料字典中的正式 Apps Script 契約](./data-dictionary.md#正式-apps-script-公開-json-目前契約)為準。未來 FastAPI 公開前端只呼叫 `/public` 唯讀端點；`/admin` 是未來內網管理面，需由後端驗證身分與權限。

## 共通規則

- Base path：`/api/v1`。僅接受 HTTPS（localhost 開發除外）。
- `Content-Type` / `Accept`：`application/json; charset=utf-8`。
- 所有時間為 UTC RFC 3339，含 `Z`；時間區間採左閉右開 `[from, to)`。
- 公開端點無登入要求，但必須限流、只回傳資料白名單並避免可猜測內部識別碼。
- 設備、延遲、事件列表使用 `page`（預設 1）及 `page_size`（預設 50，設備/事件最大 200；延遲最大 500）。超出限制回 `422`，不自動放大。服務清單由管理端維持小型、明確公開的設定集合，不分頁。
- 除 summary/services 外，歷史 API 接受明確時間區間；單次 latency 最長 31 天，events 最長 90 天。預設排序為時間新到舊；可用穩定排序鍵分頁。
- 分頁回應附 `meta.pagination`（`page`, `pageSize`, `totalItems`, `totalPages`）。資料量可能持續變動時，未來可新增 cursor，但不得在 v1 默默改變 page 語意。
- 未知欄位不得被前端信任；FastAPI 輸入/輸出使用 Pydantic Schema，公開 DTO 明確列欄位，不序列化 ORM 物件。
- 相容新增欄位可在 v1 增補；移除/改名欄位或改變語意需升主版本。舊版支援終止須有公告與期限。
- 目前瀏覽器 Adapter 會讀取設備/事件/延遲列表的所有頁面；單次最多接收 5,000 筆，超過上限或分頁期間總數改變時明確失敗，不呈現靜默截斷的資料。

## 公開端點

| Method / path | Query | Response `data` | 說明 |
|---|---|---|---|
| `GET /api/v1/public/summary` | 無 | `Summary` | 指定產生時間的公開彙總；缺少有效量測則指標為 `null`。 |
| `GET /api/v1/public/devices` | `page`, `page_size` | `{items: Device[]}` | 僅核准公開設備投影，禁止 IP、內部主機名及憑證。 |
| `GET /api/v1/public/latency` | 必填 `from`, `to`; 可選 `device_id`, `page`, `page_size` | `{items: MonitoringRecord[]}` | `from < to`，範圍最多 31 天；只有被公開的設備識別碼可查。 |
| `GET /api/v1/public/events` | 可選 `from`, `to`, `status`, `lifecycle_status`, `page`, `page_size` | `{items: Incident[]}` | 預設最近 30 天，最多 90 天；只回已審核公開摘要。`status` 篩選事件狀況，`lifecycle_status` 篩選 open/resolved。 |
| `GET /api/v1/public/services` | 無 | `{items: PublicService[]}` | 只列核准公開服務及最新狀態。 |

### Request 範例

```http
GET /api/v1/public/latency?from=2026-10-30T02%3A00%3A00Z&to=2026-10-31T02%3A00%3A00Z&page=1&page_size=100
Accept: application/json
```

### Response 範例

```json
{
  "data": {
    "items": [
      {
        "id": "sample-01",
        "deviceId": "pub_01J...",
        "timestamp": "2026-10-31T02:00:00Z",
        "latencyMs": null,
        "packetLossPct": null,
        "status": "unknown",
        "dataQuality": "missing"
      }
    ]
  },
  "meta": {
    "requestId": "req_01J...",
    "generatedAt": "2026-10-31T02:00:05Z",
    "pagination": { "page": 1, "pageSize": 100, "totalItems": 1, "totalPages": 1 }
  }
}
```

Summary `data` 直接包含其欄位，不包在 `items`。`meta` 至少包含 request id 及回應產生時間；列表另帶 pagination。

## 錯誤格式

所有錯誤採一致格式，不回傳 stack trace、SQL、主機名稱或秘密：

```json
{
  "error": {
    "code": "INVALID_TIME_RANGE",
    "message": "查詢時間範圍不符合規定。",
    "details": [{ "field": "from", "reason": "必須早於 to。" }]
  },
  "meta": { "requestId": "req_01J...", "generatedAt": "2026-10-31T02:00:05Z" }
}
```

| HTTP | code 範例 | 用途 |
|---:|---|---|
| 400 | `BAD_REQUEST` | 無法解析的 Request。 |
| 401 | `UNAUTHENTICATED` | 管理端未登入/工作階段失效。 |
| 403 | `FORBIDDEN` | 已登入但缺少權限。 |
| 404 | `NOT_FOUND` | 資源不存在或不可見。 |
| 409 | `CONFLICT` | 唯一鍵/版本衝突。 |
| 422 | `VALIDATION_ERROR`, `INVALID_TIME_RANGE` | Schema、範圍、列舉或限制不符。 |
| 429 | `RATE_LIMITED` | 超出速率；可帶 `Retry-After`。 |
| 500 | `INTERNAL_ERROR` | 通用錯誤訊息；細節只記在受控伺服器日誌。 |
| 503 | `SERVICE_UNAVAILABLE` | 服務暫時不可用；不得回成功形狀的假資料。 |

## 管理端 API 規劃（尚未實作）

| Method / path | 權限 | 用途與限制 |
|---|---|---|
| `GET /api/v1/admin/devices` | `devices:read` | 分頁查詢含內部欄位；僅 VPN/內網。 |
| `POST /api/v1/admin/devices` | `devices:write` | 建立設備；Schema 驗證、稽核；不接受前端指定敏感欄位。 |
| `PATCH /api/v1/admin/devices/{id}` | `devices:write` | 局部更新；版本衝突回 409。 |
| `DELETE /api/v1/admin/devices/{id}` | `devices:delete` | 軟停用；保留歷史關聯，不直接刪歷史資料。 |
| `GET /api/v1/admin/settings` | `settings:read` | 僅回遮罩後設定；不得回傳秘密原文。 |
| `PATCH /api/v1/admin/settings` | `settings:write` | 白名單設定、範圍驗證、變更稽核。 |
| `GET /api/v1/admin/events` | `events:read` | 查詢事件及篩選。 |
| `PATCH /api/v1/admin/events/{id}` | `events:write` | 確認/註記/結案事件，記錄操作者。 |
| `GET /api/v1/admin/users` | `users:read` | 查詢使用者，不回密碼雜湊。 |
| `POST /api/v1/admin/users` | `users:write` | 建立帳號/指派角色；不得接受前端雜湊替代後端密碼處理。 |

管理端所有寫入使用 CSRF 防護、權限檢查及稽核；停用操作仍需明確授權。正式發布前依 OpenAPI 3.1 產出完整機器可驗證規格，並在 CI 比對 schema。

## OpenAPI 3.1 精簡規格

下列規格列出 v1 公開路由和核心 Schema。正式 FastAPI 上線時須補足所有 query parameters、examples、錯誤回應及管理端 security scheme，並作為產生文件/契約測試的單一來源。

```yaml
openapi: 3.1.0
info:
  title: Network Monitoring Public API
  version: 1.0.0
servers:
  - url: https://{host}/api/v1
    variables:
      host:
        default: api.example.invalid
paths:
  /public/summary:
    get:
      operationId: getPublicSummary
      responses:
        "200":
          description: Public aggregate
          content:
            application/json:
              schema:
                type: object
                required: [data, meta]
                properties:
                  data:
                    $ref: "#/components/schemas/Summary"
                  meta:
                    $ref: "#/components/schemas/Meta"
        "429":
          $ref: "#/components/responses/ApiError"
        "503":
          $ref: "#/components/responses/ApiError"
  /public/devices:
    get:
      operationId: listPublicDevices
      parameters:
        - $ref: "#/components/parameters/Page"
        - $ref: "#/components/parameters/PageSize"
      responses:
        "200":
          description: Allowlisted public device list
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/DeviceListResponse"
        "422":
          $ref: "#/components/responses/ApiError"
  /public/latency:
    get:
      operationId: listPublicLatency
      parameters:
        - name: from
          in: query
          required: true
          schema: { type: string, format: date-time }
        - name: to
          in: query
          required: true
          schema: { type: string, format: date-time }
        - name: device_id
          in: query
          required: false
          schema: { type: string, maxLength: 64 }
        - $ref: "#/components/parameters/Page"
        - $ref: "#/components/parameters/LatencyPageSize"
      responses:
        "200":
          description: Time-bounded measurements
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/LatencyListResponse"
        "422":
          $ref: "#/components/responses/ApiError"
  /public/events:
    get:
      operationId: listPublicEvents
      parameters:
        - name: from
          in: query
          required: false
          schema: { type: string, format: date-time }
        - name: to
          in: query
          required: false
          schema: { type: string, format: date-time }
        - name: status
          in: query
          required: false
          schema: { type: string, enum: [normal, suspected, abnormal, recovered, unknown] }
        - name: lifecycle_status
          in: query
          required: false
          schema: { type: string, enum: [open, resolved] }
        - $ref: "#/components/parameters/Page"
        - $ref: "#/components/parameters/PageSize"
      responses:
        "200":
          description: Allowlisted public event list
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/EventListResponse"
        "422":
          $ref: "#/components/responses/ApiError"
  /public/services:
    get:
      operationId: listPublicServices
      responses:
        "200":
          description: Allowlisted public service list
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/ServiceListResponse"
components:
  parameters:
    Page:
      name: page
      in: query
      schema: { type: integer, minimum: 1, default: 1 }
    PageSize:
      name: page_size
      in: query
      schema: { type: integer, minimum: 1, maximum: 200, default: 50 }
    LatencyPageSize:
      name: page_size
      in: query
      schema: { type: integer, minimum: 1, maximum: 500, default: 100 }
  responses:
    ApiError:
      description: API error
      content:
        application/json:
          schema:
            $ref: "#/components/schemas/ErrorResponse"
  schemas:
    Meta:
      type: object
      required: [requestId, generatedAt]
      properties:
        requestId: { type: string }
        generatedAt: { type: string, format: date-time }
        pagination:
          type: object
          properties:
            page: { type: integer }
            pageSize: { type: integer }
            totalItems: { type: integer }
            totalPages: { type: integer }
    Summary:
      type: object
      required: [totalDevices, healthyDevices, attentionDevices, unknownDevices, averageLatencyMs, monitoringCoveragePct, updatedAt]
      properties:
        totalDevices: { type: integer, minimum: 0 }
        healthyDevices: { type: integer, minimum: 0 }
        attentionDevices: { type: integer, minimum: 0 }
        unknownDevices: { type: integer, minimum: 0 }
        averageLatencyMs: { type: [number, "null"], minimum: 0 }
        monitoringCoveragePct: { type: [number, "null"], minimum: 0, maximum: 100 }
        updatedAt: { type: string, format: date-time }
    Device:
      type: object
      required: [id, name, category, status, lastChecked, latencyMs, packetLossPct, source, updatedAt]
      properties:
        id: { type: string, maxLength: 64 }
        name: { type: string, maxLength: 120 }
        category: { type: string, enum: [network, server, endpoint, printer, other] }
        status: { type: string, enum: [normal, degraded, offline, unknown] }
        lastChecked: { type: [string, "null"], format: date-time }
        latencyMs: { type: [number, "null"], minimum: 0 }
        packetLossPct: { type: [number, "null"], minimum: 0, maximum: 100 }
        source: { type: string, maxLength: 80 }
        updatedAt: { type: string, format: date-time }
    MonitoringRecord:
      type: object
      required: [id, deviceId, timestamp, latencyMs, packetLossPct, status, dataQuality]
      properties:
        id: { type: string, maxLength: 64 }
        deviceId: { type: string, maxLength: 64 }
        timestamp: { type: string, format: date-time }
        latencyMs: { type: [number, "null"], minimum: 0 }
        packetLossPct: { type: [number, "null"], minimum: 0, maximum: 100 }
        status: { type: string, enum: [normal, degraded, offline, unknown] }
        dataQuality: { type: string, enum: [valid, partial, missing, invalid] }
    Incident:
      type: object
      required: [id, category, severity, title, description, startedAt, endedAt, status, lifecycleStatus]
      properties:
        id: { type: string, maxLength: 64 }
        category: { type: string, maxLength: 32 }
        severity: { type: string, enum: [info, warning, critical] }
        title: { type: string, maxLength: 160 }
        description: { type: string, maxLength: 1000 }
        startedAt: { type: string, format: date-time }
        endedAt: { type: [string, "null"], format: date-time }
        status: { type: string, enum: [normal, suspected, abnormal, recovered, unknown] }
        lifecycleStatus: { type: string, enum: [open, resolved] }
    PublicService:
      type: object
      required: [id, name, status, description, updatedAt, source]
      properties:
        id: { type: string, maxLength: 64 }
        name: { type: string, maxLength: 120 }
        status: { type: string, enum: [normal, degraded, offline, unknown] }
        description: { type: string, maxLength: 500 }
        updatedAt: { type: string, format: date-time }
        source: { type: string, maxLength: 80 }
    PageMeta:
      type: object
      required: [requestId, generatedAt, pagination]
      properties:
        requestId: { type: string }
        generatedAt: { type: string, format: date-time }
        pagination:
          type: object
          required: [page, pageSize, totalItems, totalPages]
          properties:
            page: { type: integer }
            pageSize: { type: integer }
            totalItems: { type: integer }
            totalPages: { type: integer }
    DeviceListResponse:
      type: object
      required: [data, meta]
      properties:
        data:
          type: object
          required: [items]
          properties:
            items: { type: array, items: { $ref: "#/components/schemas/Device" } }
        meta: { $ref: "#/components/schemas/PageMeta" }
    LatencyListResponse:
      type: object
      required: [data, meta]
      properties:
        data:
          type: object
          required: [items]
          properties:
            items: { type: array, items: { $ref: "#/components/schemas/MonitoringRecord" } }
        meta: { $ref: "#/components/schemas/PageMeta" }
    EventListResponse:
      type: object
      required: [data, meta]
      properties:
        data:
          type: object
          required: [items]
          properties:
            items: { type: array, items: { $ref: "#/components/schemas/Incident" } }
        meta: { $ref: "#/components/schemas/PageMeta" }
    ServiceListResponse:
      type: object
      required: [data, meta]
      properties:
        data:
          type: object
          required: [items]
          properties:
            items: { type: array, items: { $ref: "#/components/schemas/PublicService" } }
        meta: { $ref: "#/components/schemas/Meta" }
    ErrorResponse:
      type: object
      required: [error, meta]
      properties:
        error:
          type: object
          required: [code, message]
          properties:
            code: { type: string }
            message: { type: string }
            details: { type: array, items: { type: object } }
        meta: { $ref: "#/components/schemas/Meta" }
```
