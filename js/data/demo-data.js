const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

const devices = [
  { id: "public-edge", name: "對外網路節點", category: "network", status: "normal", lastChecked: hoursAgo(0.1), latencyMs: 24, packetLossPct: 0, source: "展示用模擬資料", updatedAt: hoursAgo(0.1) },
  { id: "service-host", name: "公開服務主機", category: "server", status: "degraded", lastChecked: hoursAgo(0.2), latencyMs: 86, packetLossPct: 2.5, source: "展示用模擬資料", updatedAt: hoursAgo(0.2) },
  { id: "public-endpoint", name: "外部連線測點", category: "endpoint", status: "offline", lastChecked: hoursAgo(0.4), latencyMs: null, packetLossPct: 100, source: "展示用模擬資料", updatedAt: hoursAgo(0.4) },
  { id: "unknown-device", name: "待確認設備", category: "other", status: "unknown", lastChecked: null, latencyMs: null, packetLossPct: null, source: "展示用模擬資料", updatedAt: hoursAgo(1) },
];

const latency = [
  { id: "sample-01", deviceId: "public-edge", timestamp: hoursAgo(24), latencyMs: 31, packetLossPct: 0, status: "normal", dataQuality: "valid" },
  { id: "sample-02", deviceId: "public-edge", timestamp: hoursAgo(21), latencyMs: 34, packetLossPct: 0, status: "normal", dataQuality: "valid" },
  { id: "sample-03", deviceId: "public-edge", timestamp: hoursAgo(18), latencyMs: 29, packetLossPct: 0, status: "normal", dataQuality: "valid" },
  { id: "sample-04", deviceId: "public-edge", timestamp: hoursAgo(15), latencyMs: null, packetLossPct: null, status: "unknown", dataQuality: "missing" },
  { id: "sample-05", deviceId: "public-edge", timestamp: hoursAgo(12), latencyMs: 42, packetLossPct: 0, status: "normal", dataQuality: "valid" },
  { id: "sample-06", deviceId: "public-edge", timestamp: hoursAgo(9), latencyMs: 58, packetLossPct: 1.2, status: "degraded", dataQuality: "valid" },
  { id: "sample-07", deviceId: "public-edge", timestamp: hoursAgo(6), latencyMs: 37, packetLossPct: 0, status: "normal", dataQuality: "valid" },
  { id: "sample-08", deviceId: "public-edge", timestamp: hoursAgo(3), latencyMs: 27, packetLossPct: 0, status: "normal", dataQuality: "valid" },
  { id: "sample-09", deviceId: "public-edge", timestamp: hoursAgo(0), latencyMs: 24, packetLossPct: 0, status: "normal", dataQuality: "valid" },
];

const events = [
  { id: "event-demo-01", category: "network", severity: "warning", title: "網路延遲短暫升高", description: "展示用事件：模擬延遲升高後已恢復一般範圍。", startedAt: hoursAgo(9), endedAt: hoursAgo(7), status: "recovered", lifecycleStatus: "resolved" },
  { id: "event-demo-02", category: "service", severity: "warning", title: "公開服務回應較慢", description: "展示用事件：此項目仍在追蹤，並非真實服務告警。", startedAt: hoursAgo(0.5), endedAt: null, status: "suspected", lifecycleStatus: "open" },
];

const services = [
  { id: "public-web", name: "公開資訊頁", status: "normal", description: "公開頁面可正常載入（模擬狀態）。", updatedAt: hoursAgo(0.1), source: "展示用模擬資料" },
  { id: "network-path", name: "對外網路路徑", status: "degraded", description: "回應時間高於一般展示基準。", updatedAt: hoursAgo(0.2), source: "展示用模擬資料" },
  { id: "mail-service", name: "郵件服務", status: "unknown", description: "目前沒有可公開的最新檢查資料。", updatedAt: hoursAgo(1), source: "展示用模擬資料" },
];

function copyRecords(records) {
  return records.map((record) => ({ ...record }));
}

export const demoDataSource = {
  label: "展示用模擬資料",
  async getDevices() { return copyRecords(devices); },
  async getLatency() { return copyRecords(latency); },
  async getEvents() { return copyRecords(events); },
  async getServices() { return copyRecords(services); },
  async getSummary() {
    const checkedDevices = devices.filter((device) => device.lastChecked !== null).length;
    const knownLatencies = devices
      .map((device) => device.latencyMs)
      .filter((value) => typeof value === "number" && Number.isFinite(value));
    return {
      totalDevices: devices.length,
      healthyDevices: devices.filter((device) => device.status === "normal").length,
      attentionDevices: devices.filter((device) => ["degraded", "offline"].includes(device.status)).length,
      unknownDevices: devices.filter((device) => device.status === "unknown").length,
      averageLatencyMs: knownLatencies.length
        ? Math.round(knownLatencies.reduce((total, value) => total + value, 0) / knownLatencies.length)
        : null,
      monitoringCoveragePct: devices.length ? Math.round((checkedDevices / devices.length) * 100) : null,
      updatedAt: new Date().toISOString(),
    };
  },
};
