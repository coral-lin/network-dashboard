
import { PUBLIC_DATA_URL, AUTO_REFRESH_MINUTES } from "./js/config/public-data-config.js";

import {
  createPublicJsonDataSource,
  loadDashboardData,
  readDashboardCache,
  writeDashboardCache,
} from "./js/services/dashboard-service.js";

import {
  renderDashboard,
  renderDashboardError,
  renderSourceNotConfigured,
  setLoadingState,
  startBrowserClock,
  renderDashboardCacheStatus,
  setDashboardMessage,
} from "./js/components/render-dashboard.js";

const refreshButton = document.querySelector("#refresh-button");
const retryButton = document.querySelector("[data-retry]");

// 記錄上一次成功顯示的資料內容。
let lastRenderedDataSnapshot = null;

// 記錄上一次讀取是否發生錯誤。
let hasLoadError = false;
let hasRenderedData = false;
let lastCacheSavedAt = null;

async function refreshDashboard() {
  if (!PUBLIC_DATA_URL) {
    renderSourceNotConfigured();
    return;
  }

  setLoadingState(true);
  if (!hasRenderedData) {
    setDashboardMessage("正在載入公開資料…");
  } else {
    renderDashboardCacheStatus("updating", lastCacheSavedAt);
  }

  try {
    const dataSource = createPublicJsonDataSource(PUBLIC_DATA_URL);
    const data = await loadDashboardData(dataSource);

    // 將整理後的資料轉成字串，用來比較新舊內容。
    const currentSnapshot = JSON.stringify(data);

    // 只有資料改變，或需要清除先前的錯誤提示時才重新渲染。
    if (
      currentSnapshot !== lastRenderedDataSnapshot ||
      hasLoadError ||
      !hasRenderedData
    ) {
      renderDashboard(data);
      lastRenderedDataSnapshot = currentSnapshot;
    } else {
      setDashboardMessage("公開資料已確認更新，內容沒有變更。");
    }

    hasRenderedData = true;
    if (writeDashboardCache(data)) {
      lastCacheSavedAt = new Date().toISOString();
    }
    renderDashboardCacheStatus("live");
    hasLoadError = false;

  } catch (error) {
    console.error("載入公開儀表板資料失敗：", error);

    renderDashboardError(error);
    if (hasRenderedData) {
      renderDashboardCacheStatus("stale", lastCacheSavedAt);
    }
    hasLoadError = true;

  } finally {
    setLoadingState(false);
  }
}

refreshButton.addEventListener("click", refreshDashboard);
retryButton.addEventListener("click", refreshDashboard);

startBrowserClock();

// 依設定的分鐘數定時重新讀取公開資料。
if (Number.isFinite(AUTO_REFRESH_MINUTES) && AUTO_REFRESH_MINUTES > 0) {
  window.setInterval(
    refreshDashboard,
    AUTO_REFRESH_MINUTES * 60 * 1000
  );
}

// 網頁初次載入時，先同步顯示上次成功保存的快取，再背景讀取正式公開資料。
const cachedDashboard = readDashboardCache();
if (cachedDashboard) {
  renderDashboard(cachedDashboard.data);
  lastRenderedDataSnapshot = JSON.stringify(cachedDashboard.data);
  hasRenderedData = true;
  lastCacheSavedAt = cachedDashboard.savedAt;
  renderDashboardCacheStatus("cached", cachedDashboard.savedAt);
}
refreshDashboard();
