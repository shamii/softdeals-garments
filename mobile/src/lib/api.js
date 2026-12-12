import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Secure storage on phones; localStorage in the browser (SecureStore has no web support).
const store =
  Platform.OS === 'web'
    ? {
        getItemAsync: async (k) => globalThis.localStorage?.getItem(k) ?? null,
        setItemAsync: async (k, v) => globalThis.localStorage?.setItem(k, v),
        deleteItemAsync: async (k) => globalThis.localStorage?.removeItem(k),
      }
    : SecureStore;

/**
 * Talks to the same REST API as the website (backend/src/routes/index.js).
 * The server address defaults to app.json → expo.extra.apiUrl and can be changed
 * on the login screen (e.g. http://192.168.1.20:5000 to use a local backend).
 */
const TOKEN_KEY = 'gsm_token';
const URL_KEY = 'gsm_api_url';
// In the browser during development use the local backend: the live API only accepts requests from its own website.
const WEB_DEV = Platform.OS === 'web' && __DEV__;
export const DEFAULT_API_URL = (WEB_DEV ? 'http://localhost:5000' : Constants.expoConfig?.extra?.apiUrl || 'https://softdeal-garment-xi.vercel.app').replace(/\/$/, '');

let token = null;
let apiUrl = DEFAULT_API_URL;
let onUnauthorized = () => {};

export async function initApi() {
  try {
    token = await store.getItemAsync(TOKEN_KEY);
    apiUrl = (await store.getItemAsync(URL_KEY)) || DEFAULT_API_URL;
  } catch {
    token = null;
  }
  return { token, apiUrl };
}

export const getToken = () => token;
export const getApiUrl = () => apiUrl;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

export async function setToken(t) {
  token = t || null;
  if (t) await store.setItemAsync(TOKEN_KEY, t);
  else await store.deleteItemAsync(TOKEN_KEY);
}

export async function setApiUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
  apiUrl = clean || DEFAULT_API_URL;
  if (clean && clean !== DEFAULT_API_URL) await store.setItemAsync(URL_KEY, clean);
  else await store.deleteItemAsync(URL_KEY);
  return apiUrl;
}

/** Full URL for an uploaded file path like /uploads/abc.jpg (Blob URLs are already absolute). */
export const fileUrl = (path) => (!path ? null : /^https?:/.test(path) ? path : `${apiUrl}${path}`);

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const query = (params) => {
  if (!params) return '';
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return qs ? `?${qs}` : '';
};

/**
 * Low-level request. Resolves to the parsed JSON body ({ success, data, meta, message, ... }).
 * `form`: plain object sent as multipart/form-data; a value { uri, name, type } is a file.
 */
export async function request(method, path, { params, body, form, timeout = 25000 } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      payload.append(k, typeof v === 'object' && v.uri ? v : String(v));
    });
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let res;
  try {
    res = await fetch(`${apiUrl}/api${path}${query(params)}`, { method, headers, body: payload, signal: controller.signal });
  } catch (err) {
    throw new ApiError(err?.name === 'AbortError' ? 'The server took too long to respond.' : `Cannot reach the server (${apiUrl}). Check your internet connection.`, 0);
  } finally {
    clearTimeout(timer);
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login')) onUnauthorized();
    // No active plan: plans are bought on the website (Razorpay checkout).
    if (res.status === 402) {
      const site = String(apiUrl).split('://').pop();
      throw new ApiError((json.message || 'Subscription required.') + ' Open ' + site + ' in a browser and go to Subscription.', 402, json.details);
    }
    throw new ApiError(json.message || `Request failed (${res.status})`, res.status, json.details);
  }
  return json;
}

export const api = {
  get: (path, params) => request('GET', path, { params }),
  post: (path, body, opts) => request('POST', path, { body: body ?? {}, ...opts }),
  put: (path, body) => request('PUT', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  delete: (path) => request('DELETE', path),
  upload: (method, path, form) => request(method, path, { form, timeout: 60000 }),
};

export const errorMessage = (err, fallback = 'Something went wrong') => err?.message || fallback;
