import { Navigate, Outlet, useLocation } from 'react-router-dom';
import ErrorState from '../components/common/ErrorState';
import Loader from '../components/common/Loader';
import { useAuth } from '../hooks/useAuth';
import { getSafeRedirectPath } from '../utils/authHelpers';

export default function GuestRoute() {
  const { isAuthenticated, isAuthLoading, sessionError, retrySessionRestore, logout } = useAuth();
  const location = useLocation();

  if (isAuthLoading) {
    return (
      <div className="session-loading-screen">
        <Loader label="Checking session..." />
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="session-loading-screen">
        <ErrorState
          title="Connection issue while checking session"
          message={sessionError}
          onRetry={retrySessionRestore}
          secondaryAction={{ label: 'Continue to sign in', onClick: logout }}
        />
      </div>
    );
  }

  if (isAuthenticated) {
    const destination = getSafeRedirectPath(location.state?.from, '/dashboard');
    return <Navigate to={destination} replace />;
  }

  return <Outlet />;
}
