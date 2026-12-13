import { createContext, useContext } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, authApi } from '../../api/http.js';

const AuthContext = createContext(null);
export const AUTH_QUERY_KEY = ['auth', 'current-user'];

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const currentUserQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: async ({ signal }) => {
      try {
        const response = await authApi.currentUser({ signal });
        return response.user;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });

  const loginMutation = useMutation({
    mutationFn: authApi.login,
    onSuccess: (response) => queryClient.setQueryData(AUTH_QUERY_KEY, response.user),
  });
  const registerMutation = useMutation({
    mutationFn: authApi.register,
    onSuccess: (response) => queryClient.setQueryData(AUTH_QUERY_KEY, response.user),
  });
  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => queryClient.setQueryData(AUTH_QUERY_KEY, null),
  });

  const value = {
    user: currentUserQuery.data ?? null,
    isLoading: currentUserQuery.isPending,
    loadError: currentUserQuery.error,
    refetchUser: currentUserQuery.refetch,
    login: loginMutation.mutateAsync,
    register: registerMutation.mutateAsync,
    logout: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
