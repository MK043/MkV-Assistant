import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../services/apiClient';
import { evaluateAutoRules } from '../services/businessLogic';

export const CAMPAIGNS_QUERY_KEY = ['campaigns'];

export function useCampaignsQuery() {
  return useQuery({
    queryKey: CAMPAIGNS_QUERY_KEY,
    queryFn: ({ signal }) => apiClient.get('/campaigns', { signal }),
    staleTime: 30_000,
  });
}

export function useCreateCampaignMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (campaignData) => apiClient.post('/campaigns', campaignData),
    onSuccess: (created) => {
      queryClient.setQueryData(CAMPAIGNS_QUERY_KEY, (prev = []) => [created, ...prev]);
      queryClient.invalidateQueries({ queryKey: CAMPAIGNS_QUERY_KEY });
    },
  });
}

export function useUpdateCampaignMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, fields }) => apiClient.patch(`/campaigns/${id}`, fields),
    onSuccess: (updated) => {
      if (!updated) return;
      queryClient.setQueryData(CAMPAIGNS_QUERY_KEY, (prev = []) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
    },
  });
}

export function useToggleCampaignMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => apiClient.patch(`/campaigns/${id}/toggle`),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: CAMPAIGNS_QUERY_KEY });
      const previousCampaigns = queryClient.getQueryData(CAMPAIGNS_QUERY_KEY);
      queryClient.setQueryData(CAMPAIGNS_QUERY_KEY, (prev = []) =>
        prev.map((c) => (c.id === id ? { ...c, active: !c.active } : c))
      );
      return { previousCampaigns };
    },
    onError: (_err, _id, context) => {
      if (context?.previousCampaigns) {
        queryClient.setQueryData(CAMPAIGNS_QUERY_KEY, context.previousCampaigns);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: CAMPAIGNS_QUERY_KEY });
    },
  });
}

export function useDuplicateCampaignMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => apiClient.post(`/campaigns/${id}/duplicate`),
    onSuccess: (duplicated) => {
      if (!duplicated) return;
      queryClient.setQueryData(CAMPAIGNS_QUERY_KEY, (prev = []) => [duplicated, ...prev]);
    },
  });
}

export function useDeleteCampaignMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => apiClient.delete(`/campaigns/${id}`),
    onSuccess: (updatedList) => {
      if (Array.isArray(updatedList)) {
        queryClient.setQueryData(CAMPAIGNS_QUERY_KEY, updatedList);
      } else {
        queryClient.invalidateQueries({ queryKey: CAMPAIGNS_QUERY_KEY });
      }
    },
  });
}

export function useLiveSyncMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.post('/campaigns/live-tick', {}),
    onSuccess: (result) => {
      if (result?.campaigns) {
        queryClient.setQueryData(CAMPAIGNS_QUERY_KEY, result.campaigns);
      }
    },
  });
}

export function useApplyAutoRulesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ campaigns, cpaGuardActive, roasScalerActive }) => {
      const evaluation = evaluateAutoRules(campaigns, {
        cpaGuardActive,
        roasScalerActive,
      });

      if (!evaluation.hasActions) {
        return { campaigns, evaluation };
      }

      const pauseIds = evaluation.campaignsToPause.map((c) => c.id);
      const scaleMap = {};
      for (const item of evaluation.campaignsToScale) {
        scaleMap[item.id] = item.nextBudget;
      }

      const updated = await apiClient.post('/campaigns/auto-rules', { pauseIds, scaleMap });
      return { campaigns: updated, evaluation };
    },
    onSuccess: (result) => {
      if (result?.campaigns) {
        queryClient.setQueryData(CAMPAIGNS_QUERY_KEY, result.campaigns);
      }
    },
  });
}
