import axios from "axios";

const API_URL_STORAGE_KEY = "incidentiq_api_base_url";
const INVESTIGATION_CACHE_PREFIX = "incidentiq_investigation_";
const DEFAULT_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

export function getApiBaseUrl() {
  try {
    const saved = localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_API_BASE_URL.replace(/\/+$/, "");
}

export function setApiBaseUrl(url) {
  const normalized = url.trim().replace(/\/+$/, "");
  localStorage.setItem(API_URL_STORAGE_KEY, normalized);
  apiClient.defaults.baseURL = normalized;
  return normalized;
}

export function resetApiBaseUrl() {
  localStorage.removeItem(API_URL_STORAGE_KEY);
  const fallback = DEFAULT_API_BASE_URL.replace(/\/+$/, "");
  apiClient.defaults.baseURL = fallback;
  return fallback;
}

export const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 120000,
  headers: {
    "Content-Type": "application/json",
  },
});

export function extractApiError(error, fallbackMessage = "Request failed") {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") {
      return detail;
    }
    if (Array.isArray(detail)) {
      return detail
        .map((item) => {
          const loc = Array.isArray(item.loc) ? item.loc.slice(1).join(".") : "";
          return loc ? `${loc}: ${item.msg}` : item.msg;
        })
        .join("; ");
    }
    if (error.code === "ERR_NETWORK") {
      return `Cannot reach backend at ${getApiBaseUrl()}. Make sure FastAPI is running and CORS is enabled.`;
    }
    if (error.message) {
      return error.message;
    }
  }
  return error?.message || fallbackMessage;
}

export async function fetchHealth() {
  const { data } = await apiClient.get("/health");
  return data;
}

export async function fetchIncidents() {
  const { data } = await apiClient.get("/incidents");
  return Array.isArray(data?.incidents) ? data.incidents : [];
}

export async function fetchIncidentById(incidentId) {
  const { data } = await apiClient.get(`/incidents/${incidentId}`);
  return data;
}

export async function createIncident(payload) {
  const { data } = await apiClient.post("/webhook/incidents", payload);
  return data;
}

export async function investigateIncident(incidentId) {
  const { data } = await apiClient.post(`/incidents/${incidentId}/investigate`);
  if (data?.investigation) {
    saveCachedInvestigation(incidentId, data.investigation);
  }
  return data;
}

export async function updateIncidentStatus(incidentId, status) {
  const { data } = await apiClient.patch(`/incidents/${incidentId}/status`, {
    status,
  });
  return data;
}

export function saveCachedInvestigation(incidentId, investigation) {
  try {
    sessionStorage.setItem(
      `${INVESTIGATION_CACHE_PREFIX}${incidentId}`,
      JSON.stringify({
        cachedAt: new Date().toISOString(),
        investigation,
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export function getCachedInvestigation(incidentId) {
  try {
    const raw = sessionStorage.getItem(`${INVESTIGATION_CACHE_PREFIX}${incidentId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
