import { useState, useCallback } from 'react';
import { apiRequest } from '../services/apiClient';

/**
 * Universal custom hook for POST / PATCH / DELETE requests via native fetch / apiClient.
 */
export function usePost(endpoint, { method = 'POST' } = {}) {
  const [data, setData] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const execute = useCallback(
    async (payload, overrideEndpoint) => {
      setIsSubmitting(true);
      setError(null);
      try {
        const target = overrideEndpoint || endpoint;
        const result = await apiRequest(target, { method, body: payload });
        setData(result);
        return result;
      } catch (err) {
        const message = err?.message || 'Помилка відправлення запиту на сервер.';
        setError(message);
        throw err;
      } finally {
        setIsSubmitting(false);
      }
    },
    [endpoint, method]
  );

  const reset = useCallback(() => {
    setData(null);
    setError(null);
  }, []);

  return { execute, data, isSubmitting, error, reset };
}
