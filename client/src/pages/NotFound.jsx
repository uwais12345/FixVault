import { Link } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import { useAuth } from '../hooks/useAuth';

export default function NotFound() {
  const { isAuthenticated } = useAuth();
  const targetPath = isAuthenticated ? '/dashboard' : '/login';
  const targetLabel = isAuthenticated ? 'Back to Dashboard' : 'Go to Sign In';

  return (
    <div className="guest-shell">
      <div className="guest-card" style={{ textAlign: 'center' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <BrandLogo showTagline />
        </div>
        <div
          className="state-box-icon"
          style={{ margin: '0 auto 1rem' }}
          aria-hidden="true"
        >
          <FileQuestion size={24} />
        </div>
        <h1 className="page-title">404 — Page not found</h1>
        <p className="page-subtitle" style={{ marginBottom: '1.5rem' }}>
          The page you requested does not exist or may have moved.
        </p>
        <Link to={targetPath} className="btn btn-primary">
          {targetLabel}
        </Link>
      </div>
    </div>
  );
}
