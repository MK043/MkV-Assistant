import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../services/apiClient';

export const FATIGUE_QUERY_KEY = ['fatigue'];

export function useFatigueQuery() {
  return useQuery({
    queryKey: FATIGUE_QUERY_KEY,
    queryFn: ({ signal }) => apiClient.get('/fatigue', { signal }),
    staleTime: 30_000,
  });
}

export function useRotateHookMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ selectedVariant, creativeId = 3 }) =>
      apiClient.post('/fatigue/rotate-hook', { selectedVariant, creativeId }),
    onSuccess: (updated) => {
      queryClient.setQueryData(FATIGUE_QUERY_KEY, updated);
    },
  });
}

export function useAddCreativeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (creativeData) => apiClient.post('/fatigue/creatives', creativeData),
    onSuccess: (updated) => {
      queryClient.setQueryData(FATIGUE_QUERY_KEY, updated);
    },
  });
}
