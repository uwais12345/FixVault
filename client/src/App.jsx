import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Loader from './components/common/Loader';
import AppLayout from './components/layout/AppLayout';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import Register from './pages/Register';
import GuestRoute from './routes/GuestRoute';
import ProtectedRoute from './routes/ProtectedRoute';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const ExploreFixes = lazy(() => import('./pages/ExploreFixes'));
const CreateFix = lazy(() => import('./pages/CreateFix'));
const FixDetails = lazy(() => import('./pages/FixDetails'));
const EditFix = lazy(() => import('./pages/EditFix'));
const MyFixes = lazy(() => import('./pages/MyFixes'));
const Profile = lazy(() => import('./pages/Profile'));

function RootRedirect() {
  const { isAuthenticated, isAuthLoading, sessionError } = useAuth();

  if (isAuthLoading) {
    return (
      <div className="session-loading-screen">
        <Loader label="Checking session..." />
      </div>
    );
  }

  if (sessionError) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />;
}

export function AppRoutes() {
  return (
    <AuthProvider>
      <Suspense
        fallback={(
          <div className="session-loading-screen">
            <Loader label="Loading page..." />
          </div>
        )}
      >
        <Routes>
          <Route path="/" element={<RootRedirect />} />

          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/fixes" element={<ExploreFixes />} />
              <Route path="/fixes/new" element={<CreateFix />} />
              <Route path="/fixes/:id" element={<FixDetails />} />
              <Route path="/fixes/:id/edit" element={<EditFix />} />
              <Route path="/my-fixes" element={<MyFixes />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
