import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';
import { ErrorState, Spinner } from '../ui/States.jsx';

function useSession() {
  const auth = useAuth();
  if (auth.isLoading) return { node: <Spinner label="Loading your session" /> };
  if (auth.error) {
    return {
      node: (
        <div className="mx-auto max-w-md p-8">
          <ErrorState
            error={auth.error}
            title="Couldn't load your session"
            onRetry={() => window.location.reload()}
          />
        </div>
      ),
    };
  }
  return { user: auth.user };
}

/** Only for signed-in users; others go to /login and come back afterwards. */
export function ProtectedRoute() {
  const location = useLocation();
  const { node, user } = useSession();
  if (node) return node;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Login/register pages: signed-in users are sent to the dashboard. */
export function PublicOnlyRoute() {
  const { node, user } = useSession();
  if (node) return node;
  if (user) return <Navigate to="/" replace />;
  return <Outlet />;
}
