import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

function resolvePageTitle(pathname) {
  if (pathname === '/dashboard') return 'Dashboard';
  if (pathname === '/fixes') return 'Explore Fixes';
  if (pathname === '/fixes/new') return 'New Fix';
  if (pathname.endsWith('/edit')) return 'Edit Fix';
  if (pathname.startsWith('/fixes/')) return 'Fix Details';
  if (pathname === '/my-fixes') return 'My Fixes';
  if (pathname === '/profile') return 'Profile';
  return 'FixVault';
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const wasOpenRef = useRef(false);

  const closeSidebar = useCallback(() => {
    setIsSidebarOpen(false);
  }, []);

  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (wasOpenRef.current && !isSidebarOpen) {
      menuButtonRef.current?.focus();
    }
    wasOpenRef.current = isSidebarOpen;
  }, [isSidebarOpen]);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar
        isOpen={isSidebarOpen}
        onClose={closeSidebar}
        onLogout={logout}
      />

      <div className="app-main-wrapper">
        <Navbar
          pageTitle={resolvePageTitle(location.pathname)}
          user={user}
          isSidebarOpen={isSidebarOpen}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          menuButtonRef={menuButtonRef}
        />

        <main id="main-content" className="app-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
