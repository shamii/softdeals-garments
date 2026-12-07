import { useCallback, useEffect, useRef, useState } from 'react';
import api, { errorMessage } from '../api/client';

export function useDebounce(value, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

/**
 * GET `url` with `params`; refetches when either changes. Ignores stale responses.
 * Returns { data, meta, loading, error, reload, setData, raw }.
 */
export function useApi(url, params) {
  const [state, setState] = useState({ data: null, meta: null, raw: null, loading: true, error: null });
  const key = JSON.stringify(params || {});
  const reqId = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const id = ++reqId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const clean = Object.fromEntries(Object.entries(JSON.parse(key)).filter(([, v]) => v !== '' && v !== undefined && v !== null));
      const res = await api.get(url, { params: clean });
      if (id === reqId.current) setState({ data: res.data.data, meta: res.data.meta, raw: res.data, loading: false, error: null });
    } catch (err) {
      if (id === reqId.current) setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
    }
  }, [url, key]);

  useEffect(() => {
    load();
  }, [load]);

  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), []);
  return { ...state, reload: load, setData };
}
