import { normalizePublicData } from "./github-status-adapter.js";

// 版本化快取鍵：未來資料結構改變時，可安全地改用新版本鍵。
const DASHBOARD_CACHE_KEY = "network-dashboard.public-data.v1";

export async function loadDashboardData(dataSource) {
  if (!dataSource || typeof dataSource.load !== "function") {
    throw new TypeError("公開資料來源未實作 load()。");
  }
  const payload = await dataSource.load();
  const data = normalizePublicData(payload);
  return { ...data, sourceLabel: dataSource.label || "公開唯讀資料" };
}

export function createPublicJsonDataSource(url) {
  if (typeof url !== "string" || url.trim() === "") {
    throw new TypeError("PUBLIC_DATA_URL 未設定。");
  }

  let publicUrl;
  try {
    publicUrl = new URL(url);
  } catch {
    throw new TypeError("公開資料 URL 必須是有效絕對網址。");
  }
  if (publicUrl.username || publicUrl.password) throw new TypeError("公開資料 URL 不可包含帳號或密碼。");
  const isLocalHttp = publicUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(publicUrl.hostname);
  if (publicUrl.protocol !== "https:" && !isLocalHttp) {
    throw new TypeError("公開資料 URL 必須使用 HTTPS。");
  }

  return {
    label: "公開唯讀資料",
    async load() {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch(publicUrl, {
          method: "GET",
          headers: { Accept: "application/json" },
          credentials: "omit",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`公開資料讀取失敗（HTTP ${response.status}）。`);
        const payload = await response.json();
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          throw new TypeError("公開資料格式無效。");
        }
        return payload;
      } catch (error) {
        if (error?.name === "AbortError") throw new Error("公開資料讀取逾時。");
        throw error;
      } finally {
        window.clearTimeout(timeoutId);
      }
    },
  };
}


/**
 * 讀取上次成功取得的公開資料快取。
 * 快取只保存已通過 normalizePublicData() 驗證的資料；不重新計算資料新鮮度。
 */
export function readDashboardCache() {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const serialized = window.localStorage.getItem(DASHBOARD_CACHE_KEY);
    if (!serialized) return null;

    const cached = JSON.parse(serialized);
    if (!cached || cached.version !== 1 || typeof cached.savedAt !== "string") return null;
    if (!Number.isFinite(Date.parse(cached.savedAt))) return null;

    const data = normalizePublicData(cached.data);
    return {
      data: { ...data, sourceLabel: "公開唯讀資料（瀏覽器快取）" },
      savedAt: cached.savedAt,
    };
  } catch (error) {
    // 儲存空間可能被停用、資料損毀或超出瀏覽器限制；不影響正式 API 讀取。
    console.warn("讀取 Dashboard 快取失敗，將改讀正式公開資料：", error);
    return null;
  }
}

/** 保存最近一次成功正規化的公開資料；快取失敗不影響正式資料顯示。 */
export function writeDashboardCache(data) {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const normalized = normalizePublicData(data);
    const cache = {
      version: 1,
      savedAt: new Date().toISOString(),
      data: normalized,
    };
    window.localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(cache));
    return true;
  } catch (error) {
    console.warn("保存 Dashboard 快取失敗，不影響本次資料顯示：", error);
    return false;
  }
}
