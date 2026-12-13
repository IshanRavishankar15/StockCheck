import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './features/auth/auth-context.jsx';
import { ProtectedRoute, PublicOnlyRoute } from './features/auth/route-guards.jsx';
import { AppShell } from './layouts/app-shell.jsx';
import { AuthPage } from './pages/auth-page.jsx';
import { DashboardPage, NotFoundPage, WorkspacePlaceholderPage } from './pages/workspace-pages.jsx';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<PublicOnlyRoute><AuthPage mode="login" /></PublicOnlyRoute>} />
            <Route path="/register" element={<PublicOnlyRoute><AuthPage mode="register" /></PublicOnlyRoute>} />
            <Route path="/" element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="products" element={<WorkspacePlaceholderPage title="Products" description="Your product catalog will appear here." />} />
              <Route path="categories" element={<WorkspacePlaceholderPage title="Categories" description="Organize products into categories from this workspace." />} />
              <Route path="movements" element={<WorkspacePlaceholderPage title="Stock movements" description="Review receiving, issuing, and adjustment activity here." />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
