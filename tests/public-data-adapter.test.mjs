import assert from "node:assert/strict";
import {
  isValidISO8601,
  normalizePublicData,
  PUBLIC_STATUS_LABELS,
} from "../js/services/github-status-adapter.js";
import {
  createPublicJsonDataSource,
  readDashboardCache,
  writeDashboardCache,
} from "../js/services/dashboard-service.js";
import {
  formatTime,
  selectWeatherSummaryItem,
  getCollectionStatusClass,
  getExternalIndicatorClass,
  getFreshnessStatusClass,
  getOverallStatusClass,
  getServiceStatusClass,
} from "../js/components/render-dashboard.js";

// 以下 fixture 僅為測試資料，不用於正式展示。
const valid = {
  summary: {
    summaryId: "test-summary",
    generatedAt: "2026-12-05T05:00:00Z",
    sourceCount: 1,
    freshSourceCount: 1,
    staleSourceCount: 0,
    failedSourceCount: 0,
    noDataSourceCount: 0,
    healthyServiceCount: 1,
    degradedServiceCount: 0,
    majorIncidentCount: 0,
    overallStatus: "operational",
  },
  weather: {
    status: "available",
    sourceId: "cwa_weather",
    location: "臺中市中區",
    collectedAt: "2026-12-05T05:00:00Z",
    items: [{
      forecastAt: "2026-12-05T06:00:00Z",
      forecastEndAt: "2026-12-05T18:00:00Z",
      temperatureC: 23,
      relativeHumidityPct: 82,
      precipitationProbabilityPct: 30,
      windSpeedKmh: 10.8,
      weatherDescription: "多雲時陰短暫陣雨。",
      dataQuality: "complete",
      freshnessStatus: "fresh",
    }, {
      forecastAt: "2026-12-05T18:00:00Z",
      forecastEndAt: "2026-12-06T06:00:00Z",
      temperatureC: 20,
      relativeHumidityPct: 88,
      precipitationProbabilityPct: null,
      windSpeedKmh: 10.8,
      weatherDescription: "多雲時晴。",
      dataQuality: "partial",
      freshnessStatus: "fresh",
    }],
  },
  metrics: {
    status: "available",
    items: [{
      sourceId: "ripe-atlas",
      metricType: "network_latency",
      subjectId: "a.root-servers.net",
      observedAt: "2026-12-05T04:59:00Z",
      collectedAt: "2026-12-05T05:00:00Z",
      valueNumber: 18.5,
      unit: "ms",
      dataQuality: "partial",
      freshnessStatus: "fresh",
    }, {
      sourceId: "ripe-atlas",
      metricType: "network_packet_loss",
      subjectId: "a.root-servers.net",
      observedAt: "2026-12-05T04:59:00Z",
      collectedAt: "2026-12-05T05:00:00Z",
      valueNumber: 0,
      unit: "%",
      dataQuality: "valid",
      freshnessStatus: "fresh",
    }],
  },
  sources: [{
    sourceId: "test-source",
    sourceName: "測試資料來源",
    enabled: true,
    lastAttemptAt: "2026-12-05T05:00:00Z",
    lastSuccessAt: "2026-12-05T05:00:00Z",
    collectionStatus: "success",
    freshnessStatus: "fresh",
    externalStatus: { indicator: "none", description: "Test status description" },
    errorSummary: "",
  }],
  services: [{
    serviceId: "test-service",
    sourceId: "test-source",
    externalServiceId: "external-test-service",
    serviceName: "測試服務",
    status: "operational",
    description: "Test service description",
    updatedAt: "2026-12-05T05:00:00Z",
    collectedAt: "2026-12-05T05:00:00Z",
  }],
  incidents: [{
    incidentId: "test-incident",
    sourceId: "test-source",
    externalIncidentId: "external-test-incident",
    name: "測試事件",
    shortlink: "https://status.example.test/incidents/test",
    status: "resolved",
    impact: "minor",
    createdAt: "2026-12-05T04:00:00Z",
    updatedAt: "2026-12-05T04:30:00Z",
    resolvedAt: "2026-12-05T04:30:00Z",
    collectedAt: "2026-12-05T05:00:00Z",
  }],
  incidentUpdates: [{
    updateId: "test-update",
    sourceId: "test-source",
    incidentId: "test-incident",
    externalUpdateId: "external-test-update",
    status: "resolved",
    body: "Test update",
    createdAt: "2026-12-05T04:30:00Z",
    displayAt: "2026-12-05T04:30:00Z",
    collectedAt: "2026-12-05T05:00:00Z",
  }],
};

const normalized = normalizePublicData(valid);
assert.deepEqual(Object.keys(normalized), [
  "summary",
  "sources",
  "metrics",
  "weather",
  "services",
  "incidents",
  "incidentUpdates",
]);
assert.deepEqual(Object.keys(normalized.summary), [
  "summaryId",
  "generatedAt",
  "sourceCount",
  "freshSourceCount",
  "staleSourceCount",
  "failedSourceCount",
  "noDataSourceCount",
  "healthyServiceCount",
  "degradedServiceCount",
  "majorIncidentCount",
  "overallStatus",
]);
assert.deepEqual(Object.keys(normalized.sources[0]), [
  "sourceId",
  "sourceName",
  "enabled",
  "lastAttemptAt",
  "lastSuccessAt",
  "collectionStatus",
  "freshnessStatus",
  "externalStatus",
  "errorSummary",
]);
assert.deepEqual(Object.keys(normalized.services[0]), [
  "serviceId",
  "sourceId",
  "externalServiceId",
  "serviceName",
  "status",
  "description",
  "updatedAt",
  "collectedAt",
]);
assert.deepEqual(Object.keys(normalized.incidents[0]), [
  "incidentId",
  "sourceId",
  "externalIncidentId",
  "name",
  "shortlink",
  "status",
  "impact",
  "createdAt",
  "updatedAt",
  "resolvedAt",
  "collectedAt",
]);
assert.deepEqual(Object.keys(normalized.incidentUpdates[0]), [
  "updateId",
  "sourceId",
  "incidentId",
  "externalUpdateId",
  "status",
  "body",
  "createdAt",
  "displayAt",
  "collectedAt",
]);
assert.equal(normalized.sources[0].externalStatus.indicator, "none");
assert.equal(normalized.sources[0].externalStatus.description, "Test status description");
assert.equal(normalized.metrics.status, "available");
assert.equal(normalized.metrics.items.length, 2);
assert.equal(normalized.metrics.items[0].dataQuality, "partial");
assert.equal(normalized.metrics.items[0].valueNumber, 18.5);
assert.equal(normalized.metrics.items[1].valueNumber, 0);
assert.equal(normalized.weather.status, "available");
assert.equal(normalized.weather.items.length, 2);
assert.equal(normalized.weather.items[0].temperatureC, 23);
assert.equal(normalized.weather.items[0].windSpeedKmh, 10.8);
assert.equal(normalized.weather.items[1].precipitationProbabilityPct, null);
assert.equal(normalized.weather.items[1].dataQuality, "partial");
const zeroPrecipitation = normalizePublicData({
  ...valid,
  weather: {
    ...valid.weather,
    items: [{ ...valid.weather.items[0], precipitationProbabilityPct: 0 }],
  },
});
assert.equal(zeroPrecipitation.weather.items[0].precipitationProbabilityPct, 0);
assert.equal(
  selectWeatherSummaryItem(normalized.weather.items, new Date("2026-12-05T07:00:00Z")),
  normalized.weather.items[0],
);
assert.equal(
  selectWeatherSummaryItem(normalized.weather.items, new Date("2026-12-05T19:00:00Z")),
  normalized.weather.items[1],
);
assert.equal(selectWeatherSummaryItem([], new Date("2026-12-05T07:00:00Z")), null);
const reverseWeather = normalizePublicData({
  ...valid,
  weather: { ...valid.weather, items: valid.weather.items.slice().reverse() },
});
assert.deepEqual(
  reverseWeather.weather.items.map((item) => item.forecastAt),
  valid.weather.items.map((item) => item.forecastAt),
);
assert.equal(normalized.incidents[0].shortlink, valid.incidents[0].shortlink);

for (const [status, label] of [
  ["operational", "正常"],
  ["degraded", "效能或部分異常"],
  ["major_outage", "重大中斷"],
  ["unknown", "未知"],
]) {
  const result = normalizePublicData({
    ...valid,
    summary: { ...valid.summary, overallStatus: status },
  });
  assert.equal(PUBLIC_STATUS_LABELS.overall[result.summary.overallStatus], label);
}
assert.equal(getOverallStatusClass("major_outage"), "status-critical");
assert.equal(
  normalizePublicData({ ...valid, summary: { ...valid.summary, overallStatus: "unsupported" } })
    .summary.overallStatus,
  "unknown",
);
assert.equal(
  normalizePublicData({ ...valid, summary: { ...valid.summary, overallStatus: null } })
    .summary.overallStatus,
  "unknown",
);

for (const [status, label, className] of [
  ["success", "收集成功", "status-operational"],
  ["failed", "資料收集失敗", "status-critical"],
  ["unknown", "收集狀態未知", "status-unknown"],
]) {
  assert.equal(PUBLIC_STATUS_LABELS.collection[status], label);
  assert.equal(getCollectionStatusClass(status), className);
}
assert.equal(
  normalizePublicData({
    ...valid,
    sources: [{ ...valid.sources[0], collectionStatus: null }],
  }).sources[0].collectionStatus,
  "unknown",
);

for (const [status, label, className] of [
  ["fresh", "資料新鮮", "status-operational"],
  ["stale", "資料已過期", "status-degraded"],
  ["no_data", "尚無資料", "status-unknown"],
  ["unknown", "新鮮度未知", "status-unknown"],
]) {
  assert.equal(PUBLIC_STATUS_LABELS.freshness[status], label);
  assert.equal(getFreshnessStatusClass(status), className);
}

for (const [indicator, label, className] of [
  ["none", "正常", "status-operational"],
  ["minor", "輕微影響", "status-degraded"],
  ["major", "重大影響", "status-critical"],
  ["critical", "嚴重影響", "status-critical"],
  ["maintenance", "維護中", "status-maintenance"],
  ["unknown", "未知", "status-unknown"],
]) {
  assert.equal(PUBLIC_STATUS_LABELS.externalIndicator[indicator], label);
  assert.equal(getExternalIndicatorClass(indicator), className);
}
const unknownExternalStatus = normalizePublicData({
  ...valid,
  sources: [{
    ...valid.sources[0],
    externalStatus: null,
    collectionStatus: "failed",
    freshnessStatus: "stale",
  }],
}).sources[0];
assert.deepEqual(unknownExternalStatus.externalStatus, {
  indicator: "unknown",
  description: "未知",
});
assert.equal(unknownExternalStatus.collectionStatus, "failed");
assert.equal(unknownExternalStatus.freshnessStatus, "stale");

for (const [status, label, className] of [
  ["operational", "正常", "status-operational"],
  ["degraded_performance", "效能降級", "status-degraded"],
  ["partial_outage", "部分中斷", "status-critical"],
  ["major_outage", "重大中斷", "status-critical"],
  ["under_maintenance", "維護中", "status-maintenance"],
  ["unknown", "未知", "status-unknown"],
]) {
  assert.equal(PUBLIC_STATUS_LABELS.service[status], label);
  assert.equal(getServiceStatusClass(status), className);
}
assert.notEqual(
  getServiceStatusClass("under_maintenance"),
  getServiceStatusClass("degraded_performance"),
);
assert.notEqual(
  getServiceStatusClass("under_maintenance"),
  getServiceStatusClass("partial_outage"),
);

const legacyPayload = { ...valid };
delete legacyPayload.metrics;
delete legacyPayload.weather;
const legacyNormalized = normalizePublicData(legacyPayload);
assert.deepEqual(legacyNormalized.metrics, { status: "no_data", items: [] });
assert.deepEqual(legacyNormalized.weather, {
  status: "no_data", sourceId: "cwa_weather", location: "", collectedAt: null, items: [],
});

const missingMetric = normalizePublicData({
  ...valid,
  metrics: {
    status: "available",
    items: [{
      sourceId: "ripe-atlas",
      metricType: "network_latency",
      subjectId: "a.root-servers.net",
      observedAt: null,
      collectedAt: "2026-12-05T05:00:00Z",
      valueNumber: 0,
      unit: "ms",
      dataQuality: "missing",
      freshnessStatus: "stale",
    }, {
      sourceId: "ripe-atlas",
      metricType: "network_packet_loss",
      subjectId: "a.root-servers.net",
      observedAt: null,
      collectedAt: "2026-12-05T05:00:00Z",
      valueNumber: 101,
      unit: "%",
      dataQuality: "valid",
      freshnessStatus: "stale",
    }],
  },
});
assert.equal(missingMetric.metrics.items[0].valueNumber, null);
assert.equal(missingMetric.metrics.items[0].dataQuality, "missing");
assert.equal(missingMetric.metrics.items[1].valueNumber, null);
assert.equal(missingMetric.metrics.items[1].dataQuality, "invalid");
assert.equal(missingMetric.metrics.items[1].freshnessStatus, "stale");
assert.throws(() => normalizePublicData({ ...valid, metrics: { status: "available", items: null } }), /metrics.items 必須是陣列/);

const weatherWithInvalidValues = normalizePublicData({
  ...valid,
  weather: {
    ...valid.weather,
    items: [{
      ...valid.weather.items[0],
      temperatureC: 99,
      relativeHumidityPct: 101,
      precipitationProbabilityPct: -1,
      windSpeedKmh: -2,
      forecastEndAt: "2026-12-05T05:00:00Z",
    }, {
      ...valid.weather.items[0],
      precipitationProbabilityPct: null,
      dataQuality: "partial",
    }],
  },
});
assert.equal(weatherWithInvalidValues.weather.items.length, 1);
assert.equal(weatherWithInvalidValues.weather.items[0].precipitationProbabilityPct, null);
assert.equal(weatherWithInvalidValues.weather.items[0].dataQuality, "partial");
assert.throws(
  () => normalizePublicData({ ...valid, weather: { status: "available", items: null } }),
  /weather.items 必須是陣列/,
);
const unsupportedWeatherSource = normalizePublicData({
  ...valid,
  weather: { ...valid.weather, sourceId: "other-source" },
});
assert.equal(unsupportedWeatherSource.weather.status, "no_data");
assert.equal(unsupportedWeatherSource.weather.items.length, 0);

const empty = normalizePublicData({
  summary: {
    ...valid.summary,
    sourceCount: 0,
    freshSourceCount: 0,
    staleSourceCount: 0,
    failedSourceCount: 0,
    noDataSourceCount: 0,
    healthyServiceCount: 0,
  },
  sources: [],
  services: [],
  incidents: [],
  incidentUpdates: [],
});
assert.equal(empty.sources.length, 0);
assert.equal(empty.services.length, 0);
assert.equal(empty.incidents.length, 0);
assert.equal(empty.incidentUpdates.length, 0);
assert.throws(
  () => normalizePublicData({ ...valid, sources: null }),
  /sources 必須是陣列/,
);
assert.throws(
  () => normalizePublicData({ data: valid }),
  /summary 必須是物件/,
);

const nullable = normalizePublicData({
  ...valid,
  sources: [{
    ...valid.sources[0],
    enabled: null,
    lastAttemptAt: null,
    lastSuccessAt: null,
    collectionStatus: null,
    freshnessStatus: null,
    externalStatus: null,
  }],
  services: [{
    ...valid.services[0],
    status: null,
    updatedAt: null,
    collectedAt: null,
  }],
  incidents: [{
    ...valid.incidents[0],
    shortlink: "javascript:alert(1)",
    createdAt: null,
    resolvedAt: null,
    collectedAt: null,
  }],
  incidentUpdates: [{
    ...valid.incidentUpdates[0],
    displayAt: null,
    createdAt: null,
    collectedAt: null,
  }],
});
assert.equal(nullable.sources[0].enabled, null);
assert.equal(nullable.sources[0].lastAttemptAt, null);
assert.equal(nullable.sources[0].collectionStatus, "unknown");
assert.equal(nullable.sources[0].freshnessStatus, "unknown");
assert.equal(nullable.services[0].status, "unknown");
assert.equal(nullable.services[0].collectedAt, null);
assert.equal(nullable.incidents[0].shortlink, null);
assert.equal(nullable.incidents[0].resolvedAt, null);
assert.equal(nullable.incidentUpdates[0].displayAt, null);

const sorted = normalizePublicData({
  ...valid,
  incidents: [
    { ...valid.incidents[0], incidentId: "older", createdAt: "2026-12-04T00:00:00Z" },
    { ...valid.incidents[0], incidentId: "newer", createdAt: "2026-12-06T00:00:00Z" },
    { ...valid.incidents[0], incidentId: "undated", createdAt: null, shortlink: "http://example.test/" },
  ],
  incidentUpdates: [
    { ...valid.incidentUpdates[0], updateId: "created-newer", displayAt: null, createdAt: "2026-12-06T00:00:00Z" },
    { ...valid.incidentUpdates[0], updateId: "display-newest", displayAt: "2026-12-07T00:00:00Z", createdAt: "2026-12-01T00:00:00Z" },
    { ...valid.incidentUpdates[0], updateId: "undated", displayAt: null, createdAt: null },
  ],
});
assert.deepEqual(sorted.incidents.map(({ incidentId }) => incidentId), [
  "newer",
  "older",
  "undated",
]);
assert.deepEqual(sorted.incidentUpdates.map(({ updateId }) => updateId), [
  "display-newest",
  "created-newer",
  "undated",
]);
assert.equal(sorted.incidents.at(-1).shortlink, null);

const invalid = normalizePublicData({
  ...valid,
  summary: { ...valid.summary, generatedAt: "not-a-date" },
  sources: [{ ...valid.sources[0], freshnessStatus: "unsupported" }],
  services: [{ ...valid.services[0], status: "unsupported", updatedAt: "bad-date" }],
  incidents: [{ ...valid.incidents[0], shortlink: "http://example.test", createdAt: "bad-date" }],
});
assert.equal(invalid.summary.generatedAt, null);
assert.equal(invalid.sources[0].freshnessStatus, "unknown");
assert.equal(invalid.services[0].status, "unknown");
assert.equal(invalid.services[0].updatedAt, null);
assert.equal(invalid.incidents[0].shortlink, null);
assert.equal(isValidISO8601("2026-02-30T00:00:00Z"), false);
assert.equal(isValidISO8601("2026-12-05T05:00:00"), false);
assert.match(formatTime("2026-12-05T05:00:00Z"), /2026\/12\/05.*下午01:00:00/);
assert.equal(formatTime(null), "無資料");

const localStorageValues = new Map();
globalThis.window = {
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  localStorage: {
    getItem(key) { return localStorageValues.has(key) ? localStorageValues.get(key) : null; },
    setItem(key, value) { localStorageValues.set(key, String(value)); },
    removeItem(key) { localStorageValues.delete(key); },
  },
};
assert.equal(writeDashboardCache(normalized), true);
const cached = readDashboardCache();
assert.ok(cached);
assert.equal(cached.data.summary.summaryId, normalized.summary.summaryId);
assert.equal(cached.data.sources.length, normalized.sources.length);
assert.equal(cached.data.sourceLabel, "公開唯讀資料（瀏覽器快取）");
assert.ok(Number.isFinite(Date.parse(cached.savedAt)));
localStorageValues.set("network-dashboard.public-data.v1", "{invalid-json");
const originalWarn = console.warn;
console.warn = () => {};
assert.equal(readDashboardCache(), null);
console.warn = originalWarn;
localStorageValues.clear();
globalThis.fetch = async () => { throw new Error("network unavailable"); };
const failedSource = createPublicJsonDataSource("https://example.invalid/public-status.json");
await assert.rejects(failedSource.load(), /network unavailable|公開資料讀取/);

console.log("Public JSON adapter, status mapping, ordering, dates, and failure cases: PASS");
