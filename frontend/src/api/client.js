import axios from 'axios';

export const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const TOKEN_KEY = 'gsm_token';

const api = axios.create({ baseURL: `${API_ORIGIN}/api`, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    // No active plan: send the shop to the subscription page.
    if (error.response?.status === 402 && error.response.data?.code === 'SUBSCRIPTION_REQUIRED' && !window.location.pathname.startsWith('/subscription')) {
      window.location.assign('/subscription');
    }
    if (error.response?.status === 401 && !/\/auth\/(login|signup|demo)/.test(error.config?.url || '')) {
      localStorage.removeItem(TOKEN_KEY);
      if (!/^\/(login|signup)/.test(window.location.pathname)) {
        window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      }
    }
    return Promise.reject(error);
  }
);

/** Human-readable message from an axios error. */
export const errorMessage = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.message || (err?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Is the backend running?' : err?.message) || fallback;

/** Full URL for an uploaded file path like /uploads/abc.jpg */
export const fileUrl = (path) => (!path ? '' : /^https?:/.test(path) ? path : `${API_ORIGIN}${path}`);

/** Build FormData from a plain object (skips undefined/null). */
export const toFormData = (obj) => {
  const fd = new FormData();
  Object.entries(obj).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    fd.append(k, v instanceof File ? v : String(v));
  });
  return fd;
};

export default api;
