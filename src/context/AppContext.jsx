import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getBackendInfo } from '../services/apiClient';
import {
  useAuth,
  useCampaignsQuery,
  useCreateCampaignMutation,
  useUpdateCampaignMutation,
  useToggleCampaignMutation,
  useDuplicateCampaignMutation,
  useDeleteCampaignMutation,
  useLiveSyncMutation,
  useApplyAutoRulesMutation,
  useStoryboardQuery,
  useGenerateStoryboardMutation,
  useAddCustomSceneMutation,
  useFatigueQuery,
  useRotateHookMutation,
  useAddCreativeMutation,
} from '../hooks';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  // Server state powered by TanStack Query + Fetch custom hooks
  const {
    user,
    token,
    isAuthenticated,
    isAuthLoading,
    authError,
    clearAuthError,
    login,
    register,
    loginWithOAuth,
    logout,
    requestPasswordReset,
  } = useAuth();
  const backendInfo = getBackendInfo();

  const campaignsQuery = useCampaignsQuery();
  const storyboardQuery = useStoryboardQuery();
  const fatigueQuery = useFatigueQuery();

  const createCampaignMutation = useCreateCampaignMutation();
  const updateCampaignMutation = useUpdateCampaignMutation();
  const toggleCampaignMutation = useToggleCampaignMutation();
  const duplicateCampaignMutation = useDuplicateCampaignMutation();
  const deleteCampaignMutation = useDeleteCampaignMutation();
  const liveSyncMutation = useLiveSyncMutation();
  const applyAutoRulesMutation = useApplyAutoRulesMutation();

  const generateStoryboardMutation = useGenerateStoryboardMutation();
  const addCustomSceneMutation = useAddCustomSceneMutation();

  const rotateHookMutation = useRotateHookMutation();
  const addCreativeMutation = useAddCreativeMutation();

  const campaigns = campaignsQuery.data ?? [];
  const storyboard = storyboardQuery.data ?? null;
  const fatigue = fatigueQuery.data ?? null;
  const isLoading = campaignsQuery.isLoading || storyboardQuery.isLoading || fatigueQuery.isLoading;

  // UI States
  const [searchQuery, setSearchQuery] = useState('');
  const [activePlatformFilter, setActivePlatformFilter] = useState('all'); // 'all' | 'Meta Ads' | 'TikTok Ads'
  const [dateRange, setDateRange] = useState('Останні 30 днів');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [liveAlert, setLiveAlert] = useState(null);
  const [liveSyncActive, setLiveSyncActive] = useState(false);

  const triggerAlert = useCallback((message) => {
    setLiveAlert(message);
    setTimeout(() => {
      setLiveAlert((curr) => (curr === message ? null : curr));
    }, 4500);
  }, []);

  const handleCreateCampaign = async (campaignData) => {
    const created = await createCampaignMutation.mutateAsync(campaignData);
    triggerAlert(`Кампанію «${created.name}» створено та активовано в аукціоні.`);
  };

  const handleUpdateCampaign = async (id, fields) => {
    const updated = await updateCampaignMutation.mutateAsync({ id, fields });
    setEditingCampaign(null);
    if (updated) {
      triggerAlert(`Кампанію «${updated.name}» успішно оновлено.`);
    }
  };

  const handleDuplicateCampaign = async (id) => {
    const duplicated = await duplicateCampaignMutation.mutateAsync(id);
    if (duplicated) {
      triggerAlert(`Створено дублікат кампанії «${duplicated.name}».`);
    }
  };

  const handleDeleteCampaign = async (id) => {
    const target = campaigns.find((c) => c.id === id);
    await deleteCampaignMutation.mutateAsync(id);
    triggerAlert(`Кампанію «${target?.name || id}» архівовано/видалено.`);
  };

  const handleSimulateLiveTick = useCallback(async () => {
    const result = await liveSyncMutation.mutateAsync();
    triggerAlert(
      `Live Sync: +${result.addedLeads} лідів, +$${result.addedSpend} витрат зафіксовано в реальному часі.`
    );
  }, [liveSyncMutation, triggerAlert]);

  const handleApplyAutoRules = async ({ cpaGuardActive, roasScalerActive }) => {
    const { evaluation } = await applyAutoRulesMutation.mutateAsync({
      campaigns,
      cpaGuardActive,
      roasScalerActive,
    });

    if (!evaluation.hasActions) {
      triggerAlert('Auto-Rules: усі активні кампанії в межах безпечних KPI. Зміни не потрібні.');
      return evaluation;
    }

    const pausedCount = evaluation.campaignsToPause.length;
    const scaledCount = evaluation.campaignsToScale.length;
    triggerAlert(
      `Auto-Rules виконано: поставлено на паузу ${pausedCount}, масштабовано (+20%) ${scaledCount}, збережено $${evaluation.savedBudgetEstimate}/день.`
    );
    return evaluation;
  };

  // Background Live Sync Simulator
  useEffect(() => {
    if (!liveSyncActive) return undefined;
    const interval = setInterval(() => {
      handleSimulateLiveTick();
    }, 7000);
    return () => clearInterval(interval);
  }, [liveSyncActive, handleSimulateLiveTick]);

  const handleToggleCampaign = async (id) => {
    await toggleCampaignMutation.mutateAsync(id);
  };

  const handleGenerateStoryboard = async (params) => {
    return generateStoryboardMutation.mutateAsync(params);
  };

  const handleAddCustomScene = async (scene) => {
    const updated = await addCustomSceneMutation.mutateAsync(scene);
    triggerAlert(`Сцену №${updated.scenes.length} додано до розкадровки.`);
    return updated;
  };

  const handleRotateHook = async (selectedVariant, creativeId = 3) => {
    return rotateHookMutation.mutateAsync({ selectedVariant, creativeId });
  };

  const handleAddCreativeToFatigue = async (creativeData) => {
    return addCreativeMutation.mutateAsync(creativeData);
  };

  const handleLogin = async (email, passwordToken) => {
    await login(email, passwordToken);
    setIsAuthModalOpen(false);
    triggerAlert(`Авторизовано як ${email} через ${backendInfo.mode === 'firebase' ? 'Firebase Auth' : 'API'}.`);
  };

  const handleRegister = async (email, passwordToken, name) => {
    await register(email, passwordToken, name);
    setIsAuthModalOpen(false);
    triggerAlert(`Створено новий акаунт ${email} у Firebase Authentication.`);
  };

  const handleOAuthLogin = async (provider) => {
    await loginWithOAuth(provider);
    setIsAuthModalOpen(false);
    triggerAlert(`Успішний вхід через ${provider} OAuth.`);
  };

  const handleLogout = async () => {
    await logout();
    triggerAlert('Ви вийшли з робочого кабінету.');
  };

  const togglePlatform = (platform) => {
    setActivePlatformFilter((prev) => (prev === platform ? 'all' : platform));
  };

  return (
    <AppContext.Provider
      value={{
        campaigns,
        storyboard,
        fatigue,
        user,
        token,
        isAuthenticated,
        isAuthLoading,
        authError,
        clearAuthError,
        searchQuery,
        setSearchQuery,
        activePlatformFilter,
        togglePlatform,
        dateRange,
        setDateRange,
        isAuthModalOpen,
        setIsAuthModalOpen,
        isCreateModalOpen,
        setIsCreateModalOpen,
        editingCampaign,
        setEditingCampaign,
        liveAlert,
        setLiveAlert,
        liveSyncActive,
        setLiveSyncActive,
        isLoading,
        isFetchingCampaigns: campaignsQuery.isFetching,
        refetchCampaigns: campaignsQuery.refetch,
        handleCreateCampaign,
        handleUpdateCampaign,
        handleDuplicateCampaign,
        handleDeleteCampaign,
        handleSimulateLiveTick,
        handleApplyAutoRules,
        handleAddCustomScene,
        handleToggleCampaign,
        handleGenerateStoryboard,
        handleRotateHook,
        handleAddCreativeToFatigue,
        handleLogin,
        handleRegister,
        handleOAuthLogin,
        handleLogout,
        handleForgotPassword: requestPasswordReset,
        backendInfo,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
