import { PUBLIC_DATA_URL, AUTO_REFRESH_MINUTES } from "./js/config/public-data-config.js";
import {
  createPublicJsonDataSource,
  loadDashboardData,
} from "./js/services/dashboard-service.js";
import {
  renderDashboard,
  renderDashboardError,
  renderSourceNotConfigured,
  setLoadingState,
  startBrowserClock,
} from "./js/components/render-dashboard.js";

const refreshButton = document.querySelector("#refresh-button");
const retryButton = document.querySelector("[data-retry]");

async function refreshDashboard() {
  if (!PUBLIC_DATA_URL) {
    renderSourceNotConfigured();
    return;
  }

  setLoadingState(true);
  try {
    const dataSource = createPublicJsonDataSource(PUBLIC_DATA_URL);
    const data = await loadDashboardData(dataSource);
    renderDashboard(data);
  } catch (error) {
    console.error("載入公開儀表板資料失敗：", error);
    renderDashboardError(error);
  } finally {
    setLoadingState(false);
  }
}

refreshButton.addEventListener("click", refreshDashboard);
retryButton.addEventListener("click", refreshDashboard);
startBrowserClock();

if (Number.isFinite(AUTO_REFRESH_MINUTES) && AUTO_REFRESH_MINUTES > 0) {
  window.setInterval(refreshDashboard, AUTO_REFRESH_MINUTES * 60 * 1000);
}

refreshDashboard();
