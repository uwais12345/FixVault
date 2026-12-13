import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Menu, Search } from 'lucide-react';
import { getUserInitials } from '../../utils/authHelpers';
import SearchBar from '../fixes/SearchBar';

export default function Navbar({
  pageTitle,
  user,
  isSidebarOpen,
  onOpenSidebar,
  menuButtonRef,
}) {
  const initials = getUserInitials(user?.name);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const currentSearch = location.pathname === '/fixes' ? (searchParams.get('q') || '') : '';

  function handleNavbarSearch(query) {
    const params = new URLSearchParams({ q: query });
    navigate(`/fixes?${params.toString()}`);
  }

  function handleNavbarClear() {
    if (location.pathname === '/fixes') {
      navigate('/fixes');
    }
  }

  return (
    <header className="top-navbar">
      <div className="navbar-left">
        <button
          ref={menuButtonRef}
          type="button"
          className="navbar-menu-btn"
          aria-label="Open navigation menu"
          aria-expanded={isSidebarOpen}
          aria-controls="primary-sidebar"
          onClick={onOpenSidebar}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        <p className="navbar-title">{pageTitle}</p>
      </div>

      <div className="navbar-actions">
        <div className="navbar-search-form">
          <SearchBar
            id="navbar-search-input"
            value={currentSearch}
            onSearch={handleNavbarSearch}
            onClear={handleNavbarClear}
            placeholder="Search fixes..."
            label="Quick search fixes"
            compact
            showSubmitButton={false}
          />
        </div>

        <Link
          to="/fixes"
          className="navbar-search-link navbar-search-mobile-link"
          aria-label="Explore and search fixes"
        >
          <Search size={16} aria-hidden="true" />
        </Link>

        <Link to="/profile" className="navbar-user-chip" aria-label={`Profile for ${user?.name || 'Developer'}`}>
          <span className="avatar-circle" aria-hidden="true">
            {initials}
          </span>
          <span className="navbar-user-name">{user?.name || 'Developer'}</span>
        </Link>
      </div>
    </header>
  );
}
