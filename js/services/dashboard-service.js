import { normalizePublicData } from "./github-status-adapter.js";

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
