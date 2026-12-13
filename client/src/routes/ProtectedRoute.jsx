import { Navigate, Outlet, useLocation } from 'react-router-dom';
import ErrorState from '../components/common/ErrorState';
import Loader from '../components/common/Loader';
import { useAuth } from '../hooks/useAuth';
import { getSafeRedirectPath } from '../utils/authHelpers';

export default function ProtectedRoute() {
  const { isAuthenticated, isAuthLoading, sessionError, retrySessionRestore, logout } = useAuth();
  const location = useLocation();

  if (isAuthLoading) {
    return (
      <div className="session-loading-screen">
        <Loader label="Verifying your FixVault session..." />
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="session-loading-screen">
        <ErrorState
          title="Unable to verify your session"
          message={sessionError}
          onRetry={retrySessionRestore}
          secondaryAction={{ label: 'Sign out', onClick: logout }}
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    const redirectTarget = getSafeRedirectPath(`${location.pathname}${location.search}`, '/dashboard');
    return <Navigate to="/login" replace state={{ from: redirectTarget }} />;
  }

  return <Outlet />;
}
