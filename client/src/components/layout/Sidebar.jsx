import { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bookmark,
  Compass,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  User,
  X,
} from 'lucide-react';
import BrandLogo from '../common/BrandLogo';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/fixes', label: 'Explore Fixes', icon: Compass, end: true },
  { to: '/fixes/new', label: 'New Fix', icon: PlusCircle },
  { to: '/my-fixes', label: 'My Fixes', icon: Bookmark },
  { to: '/profile', label: 'Profile', icon: User },
];

export default function Sidebar({ isOpen, onClose, onLogout }) {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    closeButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {isOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      <aside
        id="primary-sidebar"
        className={`sidebar ${isOpen ? 'sidebar--open' : ''}`.trim()}
        aria-label="Primary navigation"
      >
        <div className="sidebar-header">
          <NavLink to="/dashboard" onClick={onClose} style={{ textDecoration: 'none' }}>
            <BrandLogo />
          </NavLink>
          <button
            ref={closeButtonRef}
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation menu"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `nav-item ${isActive ? 'nav-item--active' : ''}`.trim()
                }
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="nav-item nav-item--danger"
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
