import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, getAuthToken, setAuthToken } from '../services/apiClient';
import { validateAuthCredentials } from '../services/businessLogic';

export const AUTH_QUERY_KEY = ['auth', 'me'];

const DEFAULT_USER = {
  name: 'Михайло Багин',
  email: 'mykhailo.bahyn@student.uzhnu.edu.ua',
  role: 'Студент ІПЗ-1 • УжНУ',
  isLoggedIn: true,
};

/**
 * Custom hook for authentication workflow (login, OAuth, logout, password reset & JWT token persistence).
 */
export function useAuth() {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState(() => getAuthToken());
  const [authError, setAuthError] = useState(null);

  const userQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: () => apiClient.get('/auth/me'),
    initialData: DEFAULT_USER,
  });

  const loginMutation = useMutation({
    mutationFn: async ({ email, passwordToken }) => {
      const validation = validateAuthCredentials({ email, token: passwordToken });
      if (!validation.valid) {
        throw new Error(validation.error);
      }
      return apiClient.post('/auth/login', { email, token: passwordToken });
    },
    onSuccess: (response) => {
      setAuthError(null);
      setAuthToken(response.token);
      setTokenState(response.token);
      queryClient.setQueryData(AUTH_QUERY_KEY, response.user);
    },
    onError: (err) => {
      setAuthError(err?.message || 'Помилка авторизації.');
    },
  });

  const oauthMutation = useMutation({
    mutationFn: async (provider) => {
      const email = `user_${String(provider).toLowerCase()}@business.mkv`;
      return apiClient.post('/auth/login', { email, provider });
    },
    onSuccess: (response) => {
      setAuthError(null);
      setAuthToken(response.token);
      setTokenState(response.token);
      queryClient.setQueryData(AUTH_QUERY_KEY, response.user);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiClient.post('/auth/logout', {}),
    onSuccess: (response) => {
      setAuthError(null);
      setAuthToken(null);
      setTokenState('');
      queryClient.setQueryData(AUTH_QUERY_KEY, response.user);
    },
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: (email) => apiClient.post('/auth/forgot-password', { email }),
  });

  const login = useCallback(
    async (email, passwordToken = 'mkv_live_token_sec_991823') => {
      return loginMutation.mutateAsync({ email, passwordToken });
    },
    [loginMutation]
  );

  const loginWithOAuth = useCallback(
    async (provider) => {
      return oauthMutation.mutateAsync(provider);
    },
    [oauthMutation]
  );

  const logout = useCallback(async () => {
    return logoutMutation.mutateAsync();
  }, [logoutMutation]);

  const requestPasswordReset = useCallback(
    async (email) => {
      return forgotPasswordMutation.mutateAsync(email);
    },
    [forgotPasswordMutation]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const user = userQuery.data || DEFAULT_USER;

  return {
    user,
    token,
    isAuthenticated: Boolean(user?.isLoggedIn),
    isAuthLoading:
      loginMutation.isPending || oauthMutation.isPending || logoutMutation.isPending,
    authError,
    clearAuthError,
    login,
    loginWithOAuth,
    logout,
    requestPasswordReset,
  };
}
