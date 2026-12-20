import { createContext, useContext, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/endpoints.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();

  // the httpOnly cookie is invisible to JS, so the server tells us who we are
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => authApi.me().catch((err) => (err.status === 401 ? null : Promise.reject(err))),
    staleTime: Infinity,
    retry: false,
  });

  const onAuthenticated = (user) => {
    queryClient.clear();
    queryClient.setQueryData(['me'], user);
  };

  const login = useMutation({ mutationFn: authApi.login, onSuccess: onAuthenticated });
  const register = useMutation({ mutationFn: authApi.register, onSuccess: onAuthenticated });
  const logout = useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(['me'], null);
    },
  });

  const value = useMemo(
    () => ({
      user: me.data ?? null,
      isLoading: me.isPending,
      error: me.error,
      login,
      register,
      logout,
    }),
    [me.data, me.isPending, me.error, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
