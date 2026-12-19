import { useCallback, useEffect, useState } from 'react';
import API from '../services/api';

export function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function usePagedResults(url, params = {}, { single = false, paginate = true } = {}) {
  const key = JSON.stringify({ url, params, single, paginate });
  const [request, setRequest] = useState({ key: '', page: 1, attempt: 0 });
  const [result, setResult] = useState({ key: '', items: [], page: 0, attempt: 0, hasMore: false, error: '' });
  const page = request.key === key ? request.page : 1;
  const attempt = request.key === key ? request.attempt : 0;

  useEffect(() => {
    setRequest({ key, page: 1, attempt: 0 });
  }, [key]);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const options = JSON.parse(key);
    API.get(options.url, {
      params: { ...options.params, ...(options.paginate && !options.single ? { page, limit: 24 } : {}) },
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      const items = options.single ? [data] : Array.isArray(data) ? data : data.items || [];
      setResult((previous) => ({
        key, page, attempt, hasMore: Boolean(data.hasMore), error: '',
        items: page > 1 && previous.key === key
          ? [...previous.items, ...items.filter((item) => !previous.items.some((old) => old._id === item._id))]
          : items,
      }));
    }).catch(() => {
      if (!controller.signal.aborted) setResult((previous) => ({
        key, page, attempt, hasMore: page > 1 && previous.key === key, error: 'Could not load results. Please try again.',
        items: page > 1 && previous.key === key ? previous.items : [],
      }));
    });
    return () => controller.abort();
  }, [key, page, attempt, url]);

  const setItems = useCallback((update) => setResult((previous) => ({
    ...previous, key, items: typeof update === 'function' ? update(previous.key === key ? previous.items : []) : update,
  })), [key]);
  const loadMore = () => setRequest({ key, page: page + 1, attempt: 0 });
  const retry = () => setRequest({ key, page, attempt: attempt + 1 });
  const current = result.key === key;
  const pending = !current || result.page !== page || result.attempt !== attempt;
  return {
    items: current ? result.items : [], setItems,
    loading: pending && page === 1,
    loadingMore: pending && page > 1,
    hasMore: current && result.hasMore, error: current ? result.error : '', loadMore, retry,
  };
}
