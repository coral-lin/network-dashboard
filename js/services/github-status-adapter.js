const FRESHNESS_LABELS = { fresh: "資料新鮮", stale: "資料已過期", no_data: "尚無資料", unknown: "新鮮度未知" };
const COLLECTION_LABELS = { success: "收集成功", failed: "資料收集失敗", unknown: "收集狀態未知" };
const SERVICE_STATUS_LABELS = {
  operational: "正常",
  degraded_performance: "效能降級",
  partial_outage: "部分中斷",
  major_outage: "重大中斷",
  under_maintenance: "維護中",
  unknown: "未知",
};

export function isValidISO8601(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})?$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth && !Number.isNaN(Date.parse(value));
}

function nullableDate(value) {
  return isValidISO8601(value) ? value : null;
}

function safeText(value) {
  return typeof value === "string" ? value : "";
}

function safeCount(value, name) {
  if (!Number.isInteger(value) || value < 0) throw new TypeError(`${name} 必須是非負整數。`);
  return value;
}

function requireObject(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${name} 必須是物件。`);
  return value;
}

function requireArray(value, name) {
  if (!Array.isArray(value)) throw new TypeError(`${name} 必須是陣列。`);
  return value;
}

function normalizeList(payload, key) {
  const value = payload[key];
  return requireArray(value ?? [], key);
}

function normalizeExternalStatus(value) {
  const source = typeof value === "string"
    ? (() => {
        try { return JSON.parse(value); } catch { return null; }
      })()
    : value;
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return { indicator: "unknown", description: "未知" };
  }
  const indicator = typeof source.indicator === "string" && source.indicator.trim()
    ? source.indicator.trim().toLowerCase()
    : "unknown";
  return {
    indicator,
    description: safeText(source.description).trim() || "未知",
  };
}

function normalizeServiceStatus(value) {
  return typeof value === "string" && SERVICE_STATUS_LABELS[value] ? value : "unknown";
}

export function normalizePublicData(payload) {
  const root = payload?.data && typeof payload.data === "object" ? payload.data : payload;
  requireObject(root, "公開資料");

  const summary = requireObject(root.summary, "summary");
  const summaryFields = [
    "summaryId", "generatedAt", "sourceCount", "freshSourceCount", "staleSourceCount",
    "failedSourceCount", "noDataSourceCount", "healthyServiceCount",
    "degradedServiceCount", "majorIncidentCount", "overallStatus",
  ];
  for (const field of summaryFields) {
    if (!(field in summary)) throw new TypeError(`summary 缺少欄位 ${field}。`);
  }

  const normalizedSummary = {
    summaryId: safeText(summary.summaryId),
    generatedAt: nullableDate(summary.generatedAt),
    sourceCount: safeCount(summary.sourceCount, "summary.sourceCount"),
    freshSourceCount: safeCount(summary.freshSourceCount, "summary.freshSourceCount"),
    staleSourceCount: safeCount(summary.staleSourceCount, "summary.staleSourceCount"),
    failedSourceCount: safeCount(summary.failedSourceCount, "summary.failedSourceCount"),
    noDataSourceCount: safeCount(summary.noDataSourceCount, "summary.noDataSourceCount"),
    healthyServiceCount: safeCount(summary.healthyServiceCount, "summary.healthyServiceCount"),
    degradedServiceCount: safeCount(summary.degradedServiceCount, "summary.degradedServiceCount"),
    majorIncidentCount: safeCount(summary.majorIncidentCount, "summary.majorIncidentCount"),
    overallStatus: typeof summary.overallStatus === "string" && summary.overallStatus.trim()
      ? summary.overallStatus.trim() : "unknown",
  };

  const sources = normalizeList(root, "sources").map((record, index) => {
    requireObject(record, `sources[${index}]`);
    const freshness = record.freshnessStatus === "fresh" || record.freshnessStatus === "stale" || record.freshnessStatus === "no_data"
      ? record.freshnessStatus : "unknown";
    const collection = record.collectionStatus === "success" || record.collectionStatus === "failed"
      ? record.collectionStatus : "unknown";
    return {
      sourceId: safeText(record.sourceId),
      sourceName: safeText(record.sourceName) || "未知來源",
      enabled: typeof record.enabled === "boolean" ? record.enabled : null,
      lastAttemptAt: nullableDate(record.lastAttemptAt),
      lastSuccessAt: nullableDate(record.lastSuccessAt),
      collectionStatus: collection,
      freshnessStatus: freshness,
      externalStatus: normalizeExternalStatus(record.externalStatus),
      errorSummary: safeText(record.errorSummary).trim(),
    };
  });

  const services = normalizeList(root, "services").map((record, index) => {
    requireObject(record, `services[${index}]`);
    return {
      serviceId: safeText(record.serviceId),
      sourceId: safeText(record.sourceId),
      externalServiceId: safeText(record.externalServiceId),
      serviceName: safeText(record.serviceName) || "未知服務",
      status: normalizeServiceStatus(record.status),
      description: safeText(record.description),
      updatedAt: nullableDate(record.updatedAt),
      collectedAt: nullableDate(record.collectedAt),
    };
  });

  const incidents = normalizeList(root, "incidents").map((record, index) => {
    requireObject(record, `incidents[${index}]`);
    return {
      incidentId: safeText(record.incidentId),
      sourceId: safeText(record.sourceId),
      externalIncidentId: safeText(record.externalIncidentId),
      name: safeText(record.name) || "未命名事件",
      shortlink: typeof record.shortlink === "string" && /^https:\/\//i.test(record.shortlink) ? record.shortlink : null,
      status: typeof record.status === "string" && record.status.trim() ? record.status.trim() : "unknown",
      impact: typeof record.impact === "string" && record.impact.trim() ? record.impact.trim() : "unknown",
      createdAt: nullableDate(record.createdAt),
      updatedAt: nullableDate(record.updatedAt),
      resolvedAt: nullableDate(record.resolvedAt),
      collectedAt: nullableDate(record.collectedAt),
    };
  }).sort((a, b) => {
    if (!a.createdAt) return 1;
    if (!b.createdAt) return -1;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });

  const incidentsById = new Map(incidents.map((incident) => [incident.incidentId, incident]));
  const incidentUpdates = normalizeList(root, "incidentUpdates").map((record, index) => {
    requireObject(record, `incidentUpdates[${index}]`);
    const incident = incidentsById.get(safeText(record.incidentId));
    return {
      updateId: safeText(record.updateId),
      sourceId: safeText(record.sourceId),
      incidentId: safeText(record.incidentId),
      incidentName: incident?.name || "未知事件",
      externalUpdateId: safeText(record.externalUpdateId),
      status: typeof record.status === "string" && record.status.trim() ? record.status.trim() : "unknown",
      body: safeText(record.body),
      createdAt: nullableDate(record.createdAt),
      displayAt: nullableDate(record.displayAt),
      collectedAt: nullableDate(record.collectedAt),
    };
  }).sort((a, b) => {
    const aTime = a.displayAt || a.createdAt;
    const bTime = b.displayAt || b.createdAt;
    if (!aTime) return 1;
    if (!bTime) return -1;
    return Date.parse(bTime) - Date.parse(aTime);
  });

  return { summary: normalizedSummary, sources, services, incidents, incidentUpdates };
}

export const PUBLIC_STATUS_LABELS = {
  freshness: FRESHNESS_LABELS,
  collection: COLLECTION_LABELS,
  service: SERVICE_STATUS_LABELS,
};
