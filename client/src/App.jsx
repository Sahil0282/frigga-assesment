import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './components/layout/Layout.jsx';
import { ProtectedRoute, PublicOnlyRoute } from './components/layout/RouteGuards.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { IncidentsPage } from './pages/IncidentsPage.jsx';
import { Spinner } from './components/ui/States.jsx';

// the detail page carries the charting library, so it loads on demand
const MonitorDetailPage = lazy(() =>
  import('./pages/MonitorDetailPage.jsx').then((m) => ({ default: m.MonitorDetailPage })),
);

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<DashboardPage />} />
            <Route
              path="/monitors/:id"
              element={
                <Suspense fallback={<Spinner label="Loading monitor" />}>
                  <MonitorDetailPage />
                </Suspense>
              }
            />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
