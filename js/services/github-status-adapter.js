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
const OVERALL_STATUS_LABELS = {
  operational: "正常",
  degraded: "效能或部分異常",
  major_outage: "重大中斷",
  unknown: "未知",
};
const EXTERNAL_INDICATOR_LABELS = {
  none: "正常",
  minor: "輕微影響",
  major: "重大影響",
  critical: "嚴重影響",
  maintenance: "維護中",
  unknown: "未知",
};
const INCIDENT_STATUS_LABELS = {
  investigating: "調查中",
  identified: "已確認原因",
  monitoring: "監控中",
  resolved: "已解決",
  unknown: "未知",
};
const INCIDENT_IMPACT_LABELS = {
  none: "無影響",
  minor: "輕微",
  major: "重大",
  critical: "嚴重",
  unknown: "未知",
};

export function isValidISO8601(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})$/.exec(value);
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

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function normalizeList(payload, key) {
  const value = payload[key];
  return requireArray(value, key);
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
  return typeof value === "string" && hasOwn(SERVICE_STATUS_LABELS, value) ? value : "unknown";
}

function normalizeOverallStatus(value) {
  return typeof value === "string" && hasOwn(OVERALL_STATUS_LABELS, value) ? value : "unknown";
}

function safeHttpsUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function normalizeWeather(value) {
  // 舊版公開 JSON 尚未包含 weather 時，維持相容並顯示尚無氣象資料。
  if (value === undefined) {
    return { status: "no_data", sourceId: "cwa_weather", location: "", collectedAt: null, items: [] };
  }

  requireObject(value, "weather");
  const status = ["available", "no_data", "unavailable"].includes(value.status)
    ? value.status : "unavailable";
  const sourceId = safeText(value.sourceId);
  const collectedAt = nullableDate(value.collectedAt);
  const items = requireArray(value.items, "weather.items").map((record, index) => {
    requireObject(record, `weather.items[${index}]`);

    const forecastAt = nullableDate(record.forecastAt);
    const forecastEndAt = nullableDate(record.forecastEndAt);
    const numberOrNull = (raw, min, max = Number.POSITIVE_INFINITY) => {
      if (raw === null || raw === undefined || raw === "") return null;
      if (typeof raw !== "number" || !Number.isFinite(raw) || raw < min || raw > max) return null;
      return raw;
    };

    const temperatureC = numberOrNull(record.temperatureC, -90, 65);
    const relativeHumidityPct = numberOrNull(record.relativeHumidityPct, 0, 100);
    const precipitationProbabilityPct = numberOrNull(record.precipitationProbabilityPct, 0, 100);
    const windSpeedKmh = numberOrNull(record.windSpeedKmh, 0);
    const weatherDescription = safeText(record.weatherDescription).trim();
    let dataQuality = record.dataQuality === "complete" || record.dataQuality === "partial"
      ? record.dataQuality : "partial";
    if ([temperatureC, relativeHumidityPct, precipitationProbabilityPct, windSpeedKmh]
      .some((number) => number === null) || !weatherDescription) {
      dataQuality = "partial";
    }

    return {
      forecastAt,
      forecastEndAt,
      temperatureC,
      relativeHumidityPct,
      precipitationProbabilityPct,
      windSpeedKmh,
      weatherDescription,
      dataQuality,
      freshnessStatus: ["fresh", "stale", "no_data"].includes(record.freshnessStatus)
        ? record.freshnessStatus : "unknown",
    };
  }).filter((item) => (
    sourceId === "cwa_weather" && item.forecastAt && item.forecastEndAt &&
    Date.parse(item.forecastEndAt) > Date.parse(item.forecastAt)
  )).sort((a, b) => Date.parse(a.forecastAt) - Date.parse(b.forecastAt));

  const safeItems = status === "available" && sourceId === "cwa_weather" ? items : [];
  return {
    status: status === "available" && safeItems.length === 0 ? "no_data" : status,
    sourceId: "cwa_weather",
    location: safeText(value.location),
    collectedAt,
    items: safeItems,
  };
}

function normalizeMetrics(value) {
  // 部署順序允許前端先更新；尚未更新的後端 V1 沒有 metrics 時視為尚無資料。
  if (value === undefined) return { status: "no_data", items: [] };
  requireObject(value, "metrics");
  const status = ["available", "no_data", "unavailable"].includes(value.status)
    ? value.status : "unavailable";
  const items = requireArray(value.items, "metrics.items").map((record, index) => {
    requireObject(record, `metrics.items[${index}]`);
    const metricType = record.metricType === "network_latency" || record.metricType === "network_packet_loss"
      ? record.metricType : "unsupported";
    const expectedUnit = metricType === "network_latency" ? "ms" : "%";
    let dataQuality = ["valid", "partial", "missing", "invalid"].includes(record.dataQuality)
      ? record.dataQuality : "invalid";
    let valueNumber = typeof record.valueNumber === "number" && Number.isFinite(record.valueNumber) && record.valueNumber >= 0
      ? record.valueNumber : null;
    if (metricType === "network_packet_loss" && valueNumber !== null && valueNumber > 100) {
      dataQuality = "invalid";
    }
    if (record.unit !== expectedUnit && valueNumber !== null) dataQuality = "invalid";
    if (dataQuality === "missing" || dataQuality === "invalid" || valueNumber === null) {
      valueNumber = null;
      if (dataQuality === "valid" || dataQuality === "partial") dataQuality = "missing";
    }
    const freshnessStatus = ["fresh", "stale", "no_data"].includes(record.freshnessStatus)
      ? record.freshnessStatus : "unknown";
    const collectedAt = nullableDate(record.collectedAt);
    if (!collectedAt) {
      dataQuality = "invalid";
      valueNumber = null;
    }
    return {
      sourceId: safeText(record.sourceId),
      metricType,
      subjectId: safeText(record.subjectId),
      observedAt: nullableDate(record.observedAt),
      collectedAt,
      valueNumber,
      unit: valueNumber === null ? null : expectedUnit,
      dataQuality,
      freshnessStatus,
    };
  }).filter((record) => record.metricType !== "unsupported" && record.sourceId === "ripe-atlas" && record.subjectId);
  const safeItems = status === "available" ? items : [];
  return {
    status: status === "available" && safeItems.length === 0 ? "no_data" : status,
    items: safeItems,
  };
}

export function normalizePublicData(payload) {
  const root = payload;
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
    overallStatus: normalizeOverallStatus(summary.overallStatus),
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
      shortlink: safeHttpsUrl(record.shortlink),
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

  const incidentUpdates = normalizeList(root, "incidentUpdates").map((record, index) => {
    requireObject(record, `incidentUpdates[${index}]`);
    return {
      updateId: safeText(record.updateId),
      sourceId: safeText(record.sourceId),
      incidentId: safeText(record.incidentId),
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

  const metrics = normalizeMetrics(root.metrics);
  const weather = normalizeWeather(root.weather);

  return { summary: normalizedSummary, sources, metrics, weather, services, incidents, incidentUpdates };
}

export const PUBLIC_STATUS_LABELS = {
  freshness: FRESHNESS_LABELS,
  collection: COLLECTION_LABELS,
  service: SERVICE_STATUS_LABELS,
  overall: OVERALL_STATUS_LABELS,
  externalIndicator: EXTERNAL_INDICATOR_LABELS,
  dataQuality: {
    valid: "完整資料",
    partial: "部分資料",
    missing: "無資料",
    invalid: "資料無效",
  },
  incidentStatus: INCIDENT_STATUS_LABELS,
  incidentImpact: INCIDENT_IMPACT_LABELS,
};
