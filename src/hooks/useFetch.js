import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../services/apiClient';

/**
 * Universal custom hook for GET data fetching via native fetch / apiClient.
 * Automatically aborts in-flight requests on unmount or endpoint change.
 */
export function useFetch(endpoint, { enabled = true, initialData = null } = {}) {
  const [data, setData] = useState(initialData);
  const [isLoading, setIsLoading] = useState(Boolean(enabled));
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const refetch = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !endpoint) {
      setIsLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let isMounted = true;

    async function fetchData() {
      setIsLoading(true);
      setError(null);
      try {
        const result = await apiClient.get(endpoint, { signal: controller.signal });
        if (isMounted) {
          setData(result);
        }
      } catch (err) {
        if (isMounted && err?.status !== 499) {
          setError(err?.message || 'Помилка завантаження даних із сервера.');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    fetchData();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [endpoint, enabled, reloadTick]);

  return { data, isLoading, error, refetch, setData };
}
