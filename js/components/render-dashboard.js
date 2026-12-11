import { PUBLIC_STATUS_LABELS } from "../services/github-status-adapter.js";

const INCIDENT_LIST_LIMIT = 5;
const incidentListState = { items: [], expanded: false };
const incidentUpdateListState = { items: [], incidents: [], expanded: false };
let listToggleListenersBound = false;

const taipeiDateTime = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const taipeiClock = taipeiDateTime;

function statusLabel(labels, status, fallback = "未知") {
  return Object.prototype.hasOwnProperty.call(labels, status) ? labels[status] : fallback;
}

function requiredElement(selector) {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`找不到必要的畫面元素：${selector}`);
  return element;
}

export function formatTime(value) {
  if (!value) return "無資料";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "時間格式無效" : taipeiDateTime.format(date);
}

function appendField(container, label, value) {
  const field = document.createElement("div");
  field.className = "detail-field";
  const fieldLabel = document.createElement("span");
  fieldLabel.className = "detail-label";
  fieldLabel.textContent = label;
  const fieldValue = document.createElement("span");
  fieldValue.className = "detail-value";
  fieldValue.textContent = value;
  field.append(fieldLabel, fieldValue);
  container.append(field);
}

function appendTimeField(container, label, value) {
  const field = document.createElement("div");
  field.className = "detail-field";
  const fieldLabel = document.createElement("span");
  fieldLabel.className = "detail-label";
  fieldLabel.textContent = label;
  const fieldValue = document.createElement("time");
  fieldValue.className = "detail-value";
  if (value) fieldValue.dateTime = value;
  fieldValue.textContent = formatTime(value);
  field.append(fieldLabel, fieldValue);
  container.append(field);
}

function appendStatusField(container, label, value, className) {
  const field = document.createElement("div");
  field.className = "detail-field";
  const fieldLabel = document.createElement("span");
  fieldLabel.className = "detail-label";
  fieldLabel.textContent = label;
  field.append(fieldLabel, createStatusPill(value, className));
  container.append(field);
}

function createStatusPill(label, className = "status-unknown") {
  const pill = document.createElement("span");
  pill.className = `status-pill ${className}`;
  pill.textContent = label;
  return pill;
}

export function getOverallStatusClass(status) {
  if (status === "operational") return "status-operational";
  if (status === "degraded") return "status-degraded";
  if (status === "major_outage") return "status-critical";
  return "status-unknown";
}

export function getCollectionStatusClass(status) {
  if (status === "success") return "status-operational";
  if (status === "failed") return "status-critical";
  return "status-unknown";
}

export function getFreshnessStatusClass(status) {
  if (status === "fresh") return "status-operational";
  if (status === "stale") return "status-degraded";
  return "status-unknown";
}

export function getExternalIndicatorClass(indicator) {
  if (indicator === "none") return "status-operational";
  if (indicator === "minor") return "status-degraded";
  if (indicator === "major" || indicator === "critical") return "status-critical";
  if (indicator === "maintenance") return "status-maintenance";
  return "status-unknown";
}

export function getIncidentStatusClass(status) {
  if (status === "resolved") return "status-operational";
  if (status === "investigating" || status === "identified" || status === "monitoring") return "status-degraded";
  return "status-unknown";
}

export function getServiceStatusClass(status) {
  if (status === "operational") return "status-operational";
  if (status === "degraded_performance") return "status-degraded";
  if (status === "partial_outage" || status === "major_outage") return "status-critical";
  if (status === "under_maintenance") return "status-maintenance";
  return "status-unknown";
}

function renderSummary(summary) {
  const overallStatus = requiredElement("#overall-status");
  overallStatus.textContent = statusLabel(PUBLIC_STATUS_LABELS.overall, summary.overallStatus);
  overallStatus.className = `status-pill overall-status ${getOverallStatusClass(summary.overallStatus)}`;
  requiredElement("#source-count").textContent = String(summary.sourceCount);
  requiredElement("#fresh-source-count").textContent = String(summary.freshSourceCount);
  requiredElement("#stale-source-count").textContent = String(summary.staleSourceCount);
  requiredElement("#failed-source-count").textContent = String(summary.failedSourceCount);
  requiredElement("#no-data-source-count").textContent = String(summary.noDataSourceCount);
  requiredElement("#healthy-service-count").textContent = String(summary.healthyServiceCount);
  requiredElement("#service-count-note").textContent =
    `異常服務：${summary.degradedServiceCount}`;
  requiredElement("#major-event-count").textContent = String(summary.majorIncidentCount);
  requiredElement("#summary-generated-at").textContent =
    `摘要產生時間：${formatTime(summary.generatedAt)}`;
}

function getDataQualityClass(quality) {
  if (quality === "valid") return "status-operational";
  if (quality === "partial") return "status-degraded";
  return "status-unknown";
}

function formatMetricValue(metric) {
  if (metric.valueNumber === null) return "無資料";
  const value = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 2 }).format(metric.valueNumber);
  return `${value} ${metric.unit}`;
}

function renderRipeAtlasMetrics(card, metrics) {
  const section = document.createElement("section");
  section.className = "source-metrics";
  const heading = document.createElement("h4");
  heading.textContent = "網路量測結果";
  section.append(heading);

  if (metrics.status === "unavailable") {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "量測資料暫時無法讀取。";
    section.append(message);
    card.append(section);
    return;
  }
  if (metrics.status === "no_data" || metrics.items.length === 0) {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "尚無 RIPE Atlas 量測資料。";
    section.append(message);
    card.append(section);
    return;
  }

  const bySubject = new Map();
  for (const metric of metrics.items) {
    if (!bySubject.has(metric.subjectId)) bySubject.set(metric.subjectId, []);
    bySubject.get(metric.subjectId).push(metric);
  }

  for (const [subjectId, items] of bySubject) {
    const targetHeading = document.createElement("p");
    targetHeading.className = "detail-label";
    targetHeading.textContent = `量測目標：${subjectId}`;
    section.append(targetHeading);

    const details = document.createElement("div");
    details.className = "source-details";
    for (const [metricType, label] of [
      ["network_latency", "RTT 中位數"],
      ["network_packet_loss", "封包遺失率"],
    ]) {
      const metric = items.find((item) => item.metricType === metricType);
      if (!metric) {
        appendField(details, label, "無資料");
        appendStatusField(details, `${label}資料品質`, "無資料", "status-unknown");
        continue;
      }
      appendField(details, label, formatMetricValue(metric));
      appendStatusField(
        details,
        `${label}資料品質`,
        statusLabel(PUBLIC_STATUS_LABELS.dataQuality, metric.dataQuality),
        getDataQualityClass(metric.dataQuality),
      );
      appendStatusField(
        details,
        `${label}新鮮度`,
        statusLabel(PUBLIC_STATUS_LABELS.freshness, metric.freshnessStatus, "新鮮度未知"),
        getFreshnessStatusClass(metric.freshnessStatus),
      );
      appendTimeField(details, `${label}觀測時間`, metric.observedAt);
      appendTimeField(details, `${label}收集時間`, metric.collectedAt);
    }
    section.append(details);
  }
  card.append(section);
}

const forecastDateFormatter = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
});
const forecastTimeFormatter = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function formatForecastRange(startValue, endValue) {
  const start = new Date(startValue);
  const end = new Date(endValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "預報時間無效";
  return `${forecastDateFormatter.format(start)} ${forecastTimeFormatter.format(start)} – ${forecastDateFormatter.format(end)} ${forecastTimeFormatter.format(end)}`;
}

function formatWeatherNumber(value, unit) {
  if (value === null || !Number.isFinite(value)) return "無資料";
  return `${new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 1 }).format(value)} ${unit}`;
}

function appendWeatherMetric(container, label, value, unit) {
  const metric = document.createElement("div");
  metric.className = "weather-metric";
  const metricLabel = document.createElement("span");
  metricLabel.className = "weather-metric-label";
  metricLabel.textContent = label;
  const metricValue = document.createElement("strong");
  metricValue.className = "weather-metric-value";
  metricValue.textContent = formatWeatherNumber(value, unit);
  metric.append(metricLabel, metricValue);
  container.append(metric);
}

function appendWeatherQuality(container, item) {
  const quality = item.dataQuality === "complete" ? "資料完整" : "部分資料";
  const qualityClass = item.dataQuality === "complete" ? "status-operational" : "status-degraded";
  const freshness = statusLabel(PUBLIC_STATUS_LABELS.freshness, item.freshnessStatus, "新鮮度未知");
  container.append(
    createStatusPill(quality, qualityClass),
    createStatusPill(freshness, getFreshnessStatusClass(item.freshnessStatus)),
  );
}

function renderWeatherMetrics(container, item) {
  const metrics = document.createElement("div");
  metrics.className = "weather-metrics-grid";
  appendWeatherMetric(metrics, "平均溫度", item.temperatureC, "°C");
  appendWeatherMetric(metrics, "相對濕度", item.relativeHumidityPct, "%");
  appendWeatherMetric(metrics, "降雨機率", item.precipitationProbabilityPct, "%");
  appendWeatherMetric(metrics, "風速", item.windSpeedKmh, "km/h");
  container.append(metrics);
}

function taipeiDateKey(value) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(value));
  return parts.filter((part) => ["year", "month", "day"].includes(part.type))
    .map((part) => part.value).join("-");
}

export function selectWeatherSummaryItem(items, now = new Date()) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  if (!Number.isFinite(nowMs)) return null;
  const current = items.find((item) => (
    Date.parse(item.forecastAt) <= nowMs && Date.parse(item.forecastEndAt) > nowMs
  ));
  if (current) return current;
  return items.find((item) => Date.parse(item.forecastAt) > nowMs) || null;
}

function renderCwaWeather(card, weather) {
  const section = document.createElement("section");
  section.className = "cwa-weather";
  const heading = document.createElement("div");
  heading.className = "weather-section-heading";
  const title = document.createElement("h4");
  title.textContent = "CWA 天氣預報";
  const location = document.createElement("span");
  location.className = "weather-location";
  location.textContent = weather.location || "預報地點未提供";
  heading.append(title, location);
  section.append(heading);

  if (weather.status === "unavailable") {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "氣象資料暫時無法讀取；資料來源收集狀態請以上方資訊為準。";
    section.append(message);
    card.append(section);
    return;
  }
  if (weather.status !== "available" || weather.items.length === 0) {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "目前尚無可顯示的 CWA 預報資料。";
    section.append(message);
    card.append(section);
    return;
  }

  const summaryItem = selectWeatherSummaryItem(weather.items);
  if (summaryItem) {
    const summary = document.createElement("article");
    summary.className = "weather-summary";
    const summaryHeading = document.createElement("div");
    summaryHeading.className = "weather-card-heading";
    const summaryTitle = document.createElement("h5");
    const todayKey = taipeiDateKey(new Date());
    const summaryTouchesToday =
      taipeiDateKey(summaryItem.forecastAt) === todayKey ||
      taipeiDateKey(summaryItem.forecastEndAt) === todayKey;
    summaryTitle.textContent = summaryTouchesToday ? "今日天氣摘要" : "下一個預報時段摘要";
    const summaryBadges = document.createElement("div");
    summaryBadges.className = "weather-badges";
    appendWeatherQuality(summaryBadges, summaryItem);
    summaryHeading.append(summaryTitle, summaryBadges);
    const period = document.createElement("p");
    period.className = "weather-period";
    period.textContent = formatForecastRange(summaryItem.forecastAt, summaryItem.forecastEndAt);
    summary.append(summaryHeading, period);
    renderWeatherMetrics(summary, summaryItem);
    if (summaryItem.weatherDescription) {
      const description = document.createElement("p");
      description.className = "weather-description";
      description.textContent = summaryItem.weatherDescription;
      summary.append(description);
    }
    section.append(summary);
  } else {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "目前沒有涵蓋現在或未來的預報區間。";
    section.append(message);
  }

  const summaryEnd = summaryItem ? Date.parse(summaryItem.forecastEndAt) : Date.now();
  const futureItems = weather.items.filter((item) => Date.parse(item.forecastAt) >= summaryEnd);

  // 只呈現台灣時區今天起算的三個日曆日；日期判斷不依賴瀏覽器本地時區。
  const todayKey = taipeiDateKey(new Date());
  const todayUtc = new Date(`${todayKey}T00:00:00Z`);
  const tomorrowUtc = new Date(todayUtc.getTime() + 24 * 60 * 60 * 1000);
  const thirdDayUtc = new Date(todayUtc.getTime() + 2 * 24 * 60 * 60 * 1000);
  const tomorrowKey = tomorrowUtc.toISOString().slice(0, 10);
  const thirdDayKey = thirdDayUtc.toISOString().slice(0, 10);
  const summaryEnd = summaryItem ? Date.parse(summaryItem.forecastEndAt) : Date.now();

  const summaryCoversToday = Boolean(summaryItem) && (
    taipeiDateKey(summaryItem.forecastAt) === todayKey ||
    taipeiDateKey(summaryItem.forecastEndAt) === todayKey
  );

  const firstForecastDateKey = summaryCoversToday ? tomorrowKey : todayKey;

  const futureItems = weather.items.filter((item) => {
    const forecastStart = Date.parse(item.forecastAt);
    if (!Number.isFinite(forecastStart) || forecastStart < summaryEnd) return false;

  const forecastDateKey = taipeiDateKey(item.forecastAt);
  return forecastDateKey >= firstForecastDateKey && forecastDateKey <= thirdDayKey;
});
  const forecastSection = document.createElement("div");
  forecastSection.className = "weather-forecast-section";
  const forecastTitle = document.createElement("h5");
  forecastTitle.textContent = "未來三天預報";
  forecastSection.append(forecastTitle);
  if (futureItems.length === 0) {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "目前沒有其他後續預報區間。";
    forecastSection.append(message);
  } else {
    const list = document.createElement("ol");
    list.className = "weather-forecast-list";
    for (const item of futureItems) {
      const entry = document.createElement("li");
      entry.className = "weather-forecast-item";
      const entryHeading = document.createElement("div");
      entryHeading.className = "weather-card-heading";
      const period = document.createElement("time");
      period.className = "weather-period";
      period.dateTime = item.forecastAt;
      period.textContent = formatForecastRange(item.forecastAt, item.forecastEndAt);
      const badges = document.createElement("div");
      badges.className = "weather-badges";
      appendWeatherQuality(badges, item);
      entryHeading.append(period, badges);
      entry.append(entryHeading);
      renderWeatherMetrics(entry, item);
      if (item.weatherDescription) {
        const description = document.createElement("p");
        description.className = "weather-description";
        description.textContent = item.weatherDescription;
        entry.append(description);
      }
      list.append(entry);
    }
    forecastSection.append(list);
  }
  section.append(forecastSection);
  if (weather.collectedAt) {
    const collected = document.createElement("p");
    collected.className = "weather-collected-at";
    collected.textContent = `氣象資料收集時間：${formatTime(weather.collectedAt)}`;
    section.append(collected);
  }
  card.append(section);
}

function renderSources(sources, metrics, weather) {
  const container = requiredElement("#source-list");
  container.replaceChildren();
  if (sources.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "目前沒有資料來源紀錄。";
    container.append(empty);
    return;
  }

  for (const source of sources) {
    const card = document.createElement("article");
    card.className = "source-card";
    const heading = document.createElement("div");
    heading.className = "source-heading";
    const name = document.createElement("h3");
    name.className = "source-name";
    name.textContent = source.sourceName;
    const freshnessLabel = statusLabel(PUBLIC_STATUS_LABELS.freshness, source.freshnessStatus, "新鮮度未知");
    const collectionLabel = statusLabel(PUBLIC_STATUS_LABELS.collection, source.collectionStatus, "收集狀態未知");
    const indicatorValue = source.externalStatus.indicator || "unknown";
    const indicatorLabel = statusLabel(PUBLIC_STATUS_LABELS.externalIndicator, indicatorValue);
    const statusBadges = document.createElement("div");
    statusBadges.className = "source-badges";
    statusBadges.append(
      createStatusPill(collectionLabel, getCollectionStatusClass(source.collectionStatus)),
      createStatusPill(freshnessLabel, getFreshnessStatusClass(source.freshnessStatus)),
    );
    heading.append(
      name,
      statusBadges,
    );
    card.append(heading);

    const details = document.createElement("div");
    details.className = "source-details";
    appendTimeField(details, "上次收集嘗試時間", source.lastAttemptAt);
    appendTimeField(details, "上次成功收集時間", source.lastSuccessAt);
    appendStatusField(
      details,
      "外部服務 indicator",
      `${indicatorValue}（${indicatorLabel}）`,
      getExternalIndicatorClass(indicatorValue),
    );
    appendField(details, "外部狀態描述", source.externalStatus.description);
    card.append(details);

    if (source.sourceId === "ripe-atlas") {
      renderRipeAtlasMetrics(card, metrics);
    }
    if (source.sourceId === "cwa_weather") {
      renderCwaWeather(card, weather);
    }

    if (source.errorSummary) {
      const error = document.createElement("p");
      error.className = "source-error";
      error.textContent = `錯誤摘要：${source.errorSummary}`;
      card.append(error);
    }
    container.append(card);
  }
}

function renderServices(services) {
  const list = requiredElement("#service-list");
  list.replaceChildren();
  if (services.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "目前沒有可顯示的 GitHub Status 服務資料。";
    list.append(empty);
    return;
  }

  for (const service of services) {
    const item = document.createElement("li");
    item.className = "service-item";
    const name = document.createElement("span");
    name.className = "service-name";
    name.textContent = service.serviceName;
    const serviceLabel = statusLabel(PUBLIC_STATUS_LABELS.service, service.status);
    const statusClass = getServiceStatusClass(service.status);
    const description = document.createElement("p");
    description.className = "service-description";
    description.textContent = service.description || "無服務描述";
    const timestamps = document.createElement("div");
    timestamps.className = "service-timestamps";
    appendTimeField(timestamps, "外部服務更新時間", service.updatedAt);
    appendTimeField(timestamps, "本系統收集時間", service.collectedAt);
    item.append(name, createStatusPill(serviceLabel, statusClass), description, timestamps);
    list.append(item);
  }
}

function renderIncidents(incidents) {
  const list = requiredElement("#incident-list");
  incidentListState.items = incidents;
  list.replaceChildren();
  const count = requiredElement("#incident-count");
  const toggleButton = requiredElement("#incident-toggle-button");
  count.textContent = `共 ${incidents.length} 筆`;
  toggleButton.hidden = incidents.length <= INCIDENT_LIST_LIMIT;
  toggleButton.textContent = incidentListState.expanded ? "收合" : "展開全部";
  toggleButton.setAttribute("aria-expanded", String(incidentListState.expanded));
  if (incidents.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "目前沒有事件資料。";
    list.append(empty);
    return;
  }

  const visibleCount = incidentListState.expanded
    ? incidents.length
    : Math.min(incidents.length, INCIDENT_LIST_LIMIT);
  for (let index = 0; index < visibleCount; index += 1) {
    const incident = incidents[index];
    const item = document.createElement("li");
    item.className = "incident-item";
    const indicator = document.createElement("span");
    indicator.className = "incident-indicator";
    indicator.setAttribute("aria-hidden", "true");
    const content = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "incident-title";
    if (incident.shortlink) {
      const link = document.createElement("a");
      link.href = incident.shortlink;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = incident.name;
      title.append(link);
    } else {
      title.textContent = incident.name;
    }
    const incidentStates = document.createElement("div");
    incidentStates.className = "incident-states";
    const incidentStatus = statusLabel(PUBLIC_STATUS_LABELS.incidentStatus, incident.status, incident.status || "未知");
    const incidentImpact = statusLabel(PUBLIC_STATUS_LABELS.incidentImpact, incident.impact, incident.impact || "未知");
    const lifecycle = incident.resolvedAt ? "已結案" : "進行中";
    incidentStates.append(
      createStatusPill(`事件狀況：${incidentStatus}`, getIncidentStatusClass(incident.status)),
      createStatusPill(
        `影響程度：${incidentImpact}`,
        incident.impact === "none"
          ? "status-operational"
          : incident.impact === "minor"
            ? "status-degraded"
            : incident.impact === "major" || incident.impact === "critical"
              ? "status-critical"
              : "status-unknown",
      ),
      createStatusPill(`生命週期：${lifecycle}`, incident.resolvedAt ? "status-operational" : "status-degraded"),
    );
    content.append(title, incidentStates);

    const meta = document.createElement("div");
    meta.className = "incident-meta";
    appendTimeField(meta, "事件建立時間", incident.createdAt);
    appendTimeField(meta, "事件更新時間", incident.updatedAt);
    appendTimeField(meta, "結案時間", incident.resolvedAt);
    appendTimeField(meta, "本系統收集時間", incident.collectedAt);
    item.append(indicator, content, meta);
    list.append(item);
  }
}

function renderIncidentUpdates(updates, incidents) {
  const list = requiredElement("#incident-update-list");
  incidentUpdateListState.items = updates;
  incidentUpdateListState.incidents = incidents;
  const incidentNames = new Map(incidents.map((incident) => [incident.incidentId, incident.name]));
  list.replaceChildren();
  const count = requiredElement("#incident-update-count");
  const toggleButton = requiredElement("#incident-update-toggle-button");
  count.textContent = `共 ${updates.length} 筆`;
  toggleButton.hidden = updates.length <= INCIDENT_LIST_LIMIT;
  toggleButton.textContent = incidentUpdateListState.expanded ? "收合" : "展開全部";
  toggleButton.setAttribute("aria-expanded", String(incidentUpdateListState.expanded));
  if (updates.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "目前沒有事件更新資料。";
    list.append(empty);
    return;
  }

  const visibleCount = incidentUpdateListState.expanded
    ? updates.length
    : Math.min(updates.length, INCIDENT_LIST_LIMIT);
  for (let index = 0; index < visibleCount; index += 1) {
    const update = updates[index];
    const item = document.createElement("li");
    item.className = "incident-update-item";
    const title = document.createElement("h3");
    title.className = "incident-update-title";
    title.textContent = incidentNames.get(update.incidentId) || "未知事件";
    const body = document.createElement("p");
    body.className = "incident-update-body";
    body.textContent = update.body || "無更新內容";
    const meta = document.createElement("div");
    meta.className = "incident-update-meta";
    const updateStatus = statusLabel(PUBLIC_STATUS_LABELS.incidentStatus, update.status, update.status || "未知");
    appendField(meta, "更新狀態", updateStatus);
    appendTimeField(meta, "事件更新時間", update.displayAt || update.createdAt);
    appendTimeField(meta, "更新建立時間", update.createdAt);
    appendTimeField(meta, "本系統收集時間", update.collectedAt);
    item.append(title, body, meta);
    list.append(item);
  }
}

function bindListToggleButtons() {
  if (listToggleListenersBound) return;
  requiredElement("#incident-toggle-button").addEventListener("click", () => {
    incidentListState.expanded = !incidentListState.expanded;
    renderIncidents(incidentListState.items);
  });
  requiredElement("#incident-update-toggle-button").addEventListener("click", () => {
    incidentUpdateListState.expanded = !incidentUpdateListState.expanded;
    renderIncidentUpdates(incidentUpdateListState.items, incidentUpdateListState.incidents);
  });
  listToggleListenersBound = true;
}

export function startBrowserClock() {
  const clock = requiredElement("#browser-clock");
  const update = () => {
    clock.textContent = taipeiClock.format(new Date());
  };
  update();
  window.setInterval(update, 1000);
}

export function setDashboardMessage(message) {
  requiredElement("#dashboard-message").textContent = message || "";
}

export function renderDashboardCacheStatus(state, savedAt = null) {
  const element = requiredElement("#dashboard-cache-status");
  if (state === "live") {
    element.hidden = true;
    element.textContent = "";
    return;
  }

  element.hidden = false;
  if (state === "updating") {
    const saved = savedAt ? `（上次保存：${formatTime(savedAt)}）` : "";
    element.textContent = `目前保留上次畫面，正在背景更新最新資料${saved}。`;
  } else if (state === "stale") {
    const saved = savedAt ? `（快取保存時間：${formatTime(savedAt)}）` : "";
    element.textContent = `最新資料讀取失敗；目前保留上次成功顯示的資料${saved}。`;
  } else {
    const formatted = savedAt ? formatTime(savedAt) : "時間未知";
    element.textContent = `目前顯示瀏覽器快取資料（保存時間：${formatted}）；正在背景確認最新資料。`;
  }
}

export function renderDashboard(data) {
  incidentListState.expanded = false;
  incidentUpdateListState.expanded = false;
  bindListToggleButtons();
  renderSummary(data.summary);
  renderSources(data.sources, data.metrics, data.weather);
  renderServices(data.services);
  renderIncidents(data.incidents);
  renderIncidentUpdates(data.incidentUpdates, data.incidents);
  requiredElement("#data-source").textContent = data.sourceLabel || "公開唯讀資料";
  requiredElement("#dashboard-error").hidden = true;
  requiredElement("#dashboard-message").textContent = data.sourceLabel?.includes("瀏覽器快取")
    ? `目前顯示上次保存的資料；摘要產生時間：${formatTime(data.summary.generatedAt)}。`
    : `公開資料已載入；摘要產生時間：${formatTime(data.summary.generatedAt)}。`;
}

export function renderSourceNotConfigured() {
  incidentListState.expanded = false;
  incidentUpdateListState.expanded = false;
  bindListToggleButtons();
  requiredElement("#dashboard-error").hidden = true;
  requiredElement("#dashboard-message").textContent = "公開資料來源尚未設定";
  requiredElement("#overall-status").textContent = "未知";
  requiredElement("#overall-status").className = "status-pill overall-status status-unknown";
  requiredElement("#source-count").textContent = "—";
  for (const selector of [
    "#fresh-source-count",
    "#stale-source-count",
    "#failed-source-count",
    "#no-data-source-count",
  ]) {
    requiredElement(selector).textContent = "—";
  }
  requiredElement("#healthy-service-count").textContent = "—";
  requiredElement("#major-event-count").textContent = "—";
  requiredElement("#service-count-note").textContent = "異常服務：—";
  requiredElement("#summary-generated-at").textContent = "摘要產生時間：無資料";
  for (const [selector, text] of [
    ["#source-list", "目前沒有資料來源紀錄。"],
    ["#service-list", "目前沒有可顯示的 GitHub Status 服務資料。"],
  ]) {
    const element = requiredElement(selector);
    element.replaceChildren();
    const empty = document.createElement(selector === "#source-list" ? "p" : "li");
    empty.className = "empty-state";
    empty.textContent = text;
    element.append(empty);
  }
  renderIncidents([]);
  renderIncidentUpdates([], []);
  requiredElement("#data-source").textContent = "尚未設定公開資料來源";
}

export function renderDashboardError(error) {
  requiredElement("#dashboard-error").hidden = false;
  requiredElement("#dashboard-error").querySelector("p").textContent =
    "公開資料讀取失敗";
  requiredElement("#dashboard-message").textContent =
    error?.message ? `公開資料讀取失敗：${error.message}` : "公開資料讀取失敗";
}

export function setLoadingState(isLoading) {
  const button = requiredElement("#refresh-button");
  button.disabled = isLoading;
  button.setAttribute("aria-busy", String(isLoading));
}
