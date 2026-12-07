import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../services/apiClient';

export const STORYBOARD_QUERY_KEY = ['storyboard'];

export function useStoryboardQuery() {
  return useQuery({
    queryKey: STORYBOARD_QUERY_KEY,
    queryFn: ({ signal }) => apiClient.get('/storyboard', { signal }),
    staleTime: 60_000,
  });
}

export function useGenerateStoryboardMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params) => apiClient.post('/storyboard/generate', params),
    onSuccess: (generated) => {
      queryClient.setQueryData(STORYBOARD_QUERY_KEY, generated);
    },
  });
}

export function useAddCustomSceneMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scene) => apiClient.post('/storyboard/scenes', scene),
    onSuccess: (updated) => {
      queryClient.setQueryData(STORYBOARD_QUERY_KEY, updated);
    },
  });
}
