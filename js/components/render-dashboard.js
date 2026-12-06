import { PUBLIC_STATUS_LABELS } from "../services/github-status-adapter.js";

const INCIDENT_LIST_LIMIT = 15;
const incidentListState = { items: [], expanded: false };
const incidentUpdateListState = { items: [], expanded: false };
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

const taipeiClock = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function requiredElement(selector) {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`找不到必要的畫面元素：${selector}`);
  return element;
}

function formatTime(value) {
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

function createStatusPill(label, className = "status-unknown") {
  const pill = document.createElement("span");
  pill.className = `status-pill ${className}`;
  pill.textContent = label;
  return pill;
}

function renderSummary(summary) {
  const overall = summary.overallStatus === "operational"
    ? "正常"
    : summary.overallStatus === "degraded"
      ? "效能或部分異常"
      : summary.overallStatus === "major"
        ? "重大異常"
        : summary.overallStatus === "under_maintenance"
          ? "維護中"
          : "未知";
  requiredElement("#overall-status").textContent = overall;
  requiredElement("#source-count").textContent = String(summary.sourceCount);
  requiredElement("#source-count-note").textContent =
    `${summary.freshSourceCount} 新鮮 · ${summary.staleSourceCount} 過期 · ${summary.failedSourceCount} 收集失敗 · ${summary.noDataSourceCount} 尚無資料`;
  requiredElement("#healthy-service-count").textContent = String(summary.healthyServiceCount);
  requiredElement("#service-count-note").textContent =
    `${summary.healthyServiceCount} 正常 · ${summary.degradedServiceCount} 異常`;
  requiredElement("#major-event-count").textContent = String(summary.majorIncidentCount);
  requiredElement("#summary-generated-at").textContent =
    `摘要時間：${formatTime(summary.generatedAt)}`;
}

function renderSources(sources) {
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
    const freshnessLabel = PUBLIC_STATUS_LABELS.freshness[source.freshnessStatus] || "新鮮度未知";
    const collectionLabel = PUBLIC_STATUS_LABELS.collection[source.collectionStatus] || "收集狀態未知";
    heading.append(
      name,
      createStatusPill(freshnessLabel, source.freshnessStatus === "fresh" ? "status-operational" : "status-unknown"),
    );
    card.append(heading);

    const details = document.createElement("div");
    details.className = "source-details";
    appendField(details, "收集狀態", collectionLabel);
    appendField(details, "最後嘗試", formatTime(source.lastAttemptAt));
    appendField(details, "最近成功", formatTime(source.lastSuccessAt));
    appendField(details, "外部 indicator", source.externalStatus.indicator);
    appendField(details, "外部狀態描述", source.externalStatus.description);
    card.append(details);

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
    const statusLabel = PUBLIC_STATUS_LABELS.service[service.status] || "未知";
    const statusClass = service.status === "operational"
      ? "status-operational"
      : service.status === "unknown"
        ? "status-unknown"
        : "status-degraded";
    const description = document.createElement("p");
    description.className = "service-description";
    description.textContent = service.description || "無服務描述";
    const updated = document.createElement("time");
    updated.className = "service-updated";
    if (service.updatedAt) updated.dateTime = service.updatedAt;
    updated.textContent = `更新：${formatTime(service.updatedAt)}${service.collectedAt ? ` · 收集：${formatTime(service.collectedAt)}` : ""}`;
    item.append(name, createStatusPill(statusLabel, statusClass), description, updated);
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
    const details = document.createElement("p");
    details.className = "incident-description";
    details.textContent = `impact：${incident.impact} · status：${incident.status}`;
    content.append(title, details);

    const meta = document.createElement("div");
    meta.className = "incident-meta";
    appendField(meta, "建立", formatTime(incident.createdAt));
    appendField(meta, "更新", formatTime(incident.updatedAt));
    appendField(meta, "結案", formatTime(incident.resolvedAt));
    item.append(indicator, content, meta);
    list.append(item);
  }
}

function renderIncidentUpdates(updates) {
  const list = requiredElement("#incident-update-list");
  incidentUpdateListState.items = updates;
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
    title.textContent = update.incidentName;
    const body = document.createElement("p");
    body.className = "incident-update-body";
    body.textContent = update.body || "無更新內容";
    const meta = document.createElement("div");
    meta.className = "incident-update-meta";
    appendField(meta, "狀態", update.status);
    appendField(meta, "顯示時間", formatTime(update.displayAt || update.createdAt));
    appendField(meta, "建立時間", formatTime(update.createdAt));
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
    renderIncidentUpdates(incidentUpdateListState.items);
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

export function renderDashboard(data) {
  incidentListState.expanded = false;
  incidentUpdateListState.expanded = false;
  bindListToggleButtons();
  renderSummary(data.summary);
  renderSources(data.sources);
  renderServices(data.services);
  renderIncidents(data.incidents);
  renderIncidentUpdates(data.incidentUpdates);
  requiredElement("#data-source").textContent = data.sourceLabel || "公開唯讀資料";
  requiredElement("#dashboard-error").hidden = true;
  requiredElement("#dashboard-message").textContent =
    `資料已載入；來源資料更新摘要：${formatTime(data.summary.generatedAt)}。`;
}

export function renderSourceNotConfigured() {
  incidentListState.expanded = false;
  incidentUpdateListState.expanded = false;
  bindListToggleButtons();
  requiredElement("#dashboard-error").hidden = true;
  requiredElement("#dashboard-message").textContent = "公開資料來源尚未設定";
  requiredElement("#overall-status").textContent = "未知";
  requiredElement("#source-count").textContent = "—";
  requiredElement("#healthy-service-count").textContent = "—";
  requiredElement("#major-event-count").textContent = "—";
  requiredElement("#source-count-note").textContent = "尚無公開資料";
  requiredElement("#service-count-note").textContent = "尚無公開資料";
  requiredElement("#summary-generated-at").textContent = "摘要時間：無資料";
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
  renderIncidentUpdates([]);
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
  if (isLoading) requiredElement("#dashboard-message").textContent = "正在載入公開資料…";
}
