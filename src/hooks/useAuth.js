import { useState, useCallback, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, getAuthToken, setAuthToken } from '../services/apiClient';
import { getBackendMode } from '../services/firebase';
import { firebaseAuthService, GUEST_USER } from '../services/firebaseAuth';
import { validateAuthCredentials } from '../services/businessLogic';

export const AUTH_QUERY_KEY = ['auth', 'me'];

const FALLBACK_MOCK_USER = {
  name: 'Михайло Багин',
  email: 'mykhailo.bahyn@student.uzhnu.edu.ua',
  role: 'Студент ІПЗ-1 • УжНУ',
  isLoggedIn: true,
};

/**
 * Custom hook for authentication workflow (Firebase Auth Email/Password, Registration,
 * Google OAuth, Password Reset, real-time onAuthStateChanged sync & ID Token persistence).
 */
export function useAuth() {
  const queryClient = useQueryClient();
  const isFirebaseMode = getBackendMode() === 'firebase';
  const [token, setTokenState] = useState(() => getAuthToken());
  const [authError, setAuthError] = useState(null);

  const userQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: () => apiClient.get('/auth/me'),
    initialData: isFirebaseMode ? GUEST_USER : FALLBACK_MOCK_USER,
    staleTime: 60_000,
  });

  // Subscribe to real-time Firebase Auth session state changes
  useEffect(() => {
    if (!isFirebaseMode) return undefined;
    const unsubscribe = firebaseAuthService.subscribe(({ user: syncedUser, token: idToken }) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, syncedUser);
      setAuthToken(idToken || null);
      setTokenState(idToken || '');
    });
    return unsubscribe;
  }, [isFirebaseMode, queryClient]);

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

  const registerMutation = useMutation({
    mutationFn: async ({ email, passwordToken, name }) => {
      const validation = validateAuthCredentials({ email, token: passwordToken });
      if (!validation.valid) {
        throw new Error(validation.error);
      }
      return apiClient.post('/auth/register', { email, token: passwordToken, name });
    },
    onSuccess: (response) => {
      setAuthError(null);
      setAuthToken(response.token);
      setTokenState(response.token);
      queryClient.setQueryData(AUTH_QUERY_KEY, response.user);
    },
    onError: (err) => {
      setAuthError(err?.message || 'Помилка реєстрації користувача.');
    },
  });

  const oauthMutation = useMutation({
    mutationFn: async (provider) => {
      return apiClient.post('/auth/oauth', { provider });
    },
    onSuccess: (response) => {
      setAuthError(null);
      setAuthToken(response.token);
      setTokenState(response.token);
      queryClient.setQueryData(AUTH_QUERY_KEY, response.user);
    },
    onError: (err) => {
      setAuthError(err?.message || 'Помилка OAuth-авторизації.');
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
    onError: (err) => {
      setAuthError(err?.message || 'Не вдалося надіслати лист для відновлення пароля.');
    },
  });

  const login = useCallback(
    async (email, passwordToken) => {
      return loginMutation.mutateAsync({ email, passwordToken });
    },
    [loginMutation]
  );

  const register = useCallback(
    async (email, passwordToken, name = '') => {
      return registerMutation.mutateAsync({ email, passwordToken, name });
    },
    [registerMutation]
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

  const user = userQuery.data || (isFirebaseMode ? GUEST_USER : FALLBACK_MOCK_USER);

  return {
    user,
    token,
    isAuthenticated: Boolean(user?.isLoggedIn),
    isAuthLoading:
      loginMutation.isPending ||
      registerMutation.isPending ||
      oauthMutation.isPending ||
      logoutMutation.isPending,
    authError,
    clearAuthError,
    login,
    register,
    loginWithOAuth,
    logout,
    requestPasswordReset,
  };
}
