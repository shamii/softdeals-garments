import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api, errorMessage } from './api';

export function useDebounce(value, delay = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

/**
 * GET `path` with `params`. Refetches when they change and whenever the screen
 * comes back into focus (so lists update after editing on another screen).
 * Returns { data, meta, raw, loading, refreshing, error, reload, refresh, setData }.
 */
export function useApi(path, params) {
  const [state, setState] = useState({ data: null, meta: null, raw: null, loading: true, error: null });
  const [refreshing, setRefreshing] = useState(false);
  const key = JSON.stringify(params || {});
  const reqId = useRef(0);
  const firstFocus = useRef(true);

  const load = useCallback(async () => {
    if (!path) return;
    const id = ++reqId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await api.get(path, JSON.parse(key));
      if (id === reqId.current) setState({ data: res.data, meta: res.meta, raw: res, loading: false, error: null });
    } catch (err) {
      if (id === reqId.current) setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
    }
  }, [path, key]);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      load();
    }, [load])
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), []);
  return { ...state, refreshing, reload: load, refresh, setData };
}

/**
 * Paged list (page/limit API) with infinite scroll.
 * Returns { items, meta, loading, loadingMore, refreshing, error, loadMore, refresh, reload }.
 */
export function usePagedApi(path, params, limit = 20) {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const key = JSON.stringify(params || {});
  const reqId = useRef(0);
  const firstFocus = useRef(true);

  const fetchPage = useCallback(
    async (page) => {
      const id = ++reqId.current;
      try {
        const res = await api.get(path, { ...JSON.parse(key), page, limit });
        if (id !== reqId.current) return;
        setItems((prev) => (page === 1 ? res.data : [...prev, ...res.data]));
        setMeta(res.meta);
        setError(null);
      } catch (err) {
        if (id === reqId.current) setError(errorMessage(err));
      }
    },
    [path, key, limit]
  );

  const reload = useCallback(async () => {
    setLoading(true);
    await fetchPage(1);
    setLoading(false);
  }, [fetchPage]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    reload();
  }, [reload]);

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      fetchPage(1);
    }, [fetchPage])
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await fetchPage(1);
    setRefreshing(false);
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !meta || meta.page >= meta.pages) return;
    setLoadingMore(true);
    await fetchPage(meta.page + 1);
    setLoadingMore(false);
  }, [loading, loadingMore, meta, fetchPage]);

  return { items, setItems, meta, loading, loadingMore, refreshing, error, loadMore, refresh, reload };
}
