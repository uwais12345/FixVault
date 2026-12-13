import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, LogOut, PlusCircle, ThumbsUp, Wrench } from 'lucide-react';
import { fetchFixes } from '../api/fixesApi';
import Button from '../components/common/Button';
import ErrorState from '../components/common/ErrorState';
import Loader from '../components/common/Loader';
import StatCard from '../components/dashboard/StatCard';
import { useAuth } from '../hooks/useAuth';
import { getAuthorId, getUserId, getUserInitials } from '../utils/authHelpers';
import { formatDate } from '../utils/formatDate';
import { getUpvoteCount } from '../utils/fixHelpers';

export default function Profile() {
  const { user, logout } = useAuth();

  const [fixes, setFixes] = useState([]);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState('');

  const abortRef = useRef(null);
  const requestIdRef = useRef(0);

  const loadContributions = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoadingStats(true);
    setStatsError('');

    try {
      const data = await fetchFixes({ signal: controller.signal });
      if (requestId !== requestIdRef.current) return;
      setFixes(Array.isArray(data) ? data : []);
      setIsLoadingStats(false);
    } catch (error) {
      if (error?.isCanceled || requestId !== requestIdRef.current) return;
      setStatsError(error?.message || 'Unable to load contribution summary.');
      setIsLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    loadContributions();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadContributions]);

  const currentUserId = getUserId(user);
  const initials = getUserInitials(user?.name);

  const { authoredCount, receivedUpvotes } = useMemo(() => {
    const authored = fixes.filter(
      (fix) => Boolean(currentUserId) && getAuthorId(fix?.author) === currentUserId,
    );
    const upvotes = authored.reduce((sum, fix) => sum + getUpvoteCount(fix), 0);
    return {
      authoredCount: authored.length,
      receivedUpvotes: upvotes,
    };
  }, [fixes, currentUserId]);

  return (
    <section className="profile-stack">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Profile</h1>
          <p className="page-subtitle">Your verified FixVault developer account and contributions.</p>
        </div>
      </div>

      <article className="card">
        <div className="profile-hero">
          <div className="profile-identity">
            <span className="avatar-circle profile-avatar-lg" aria-hidden="true">
              {initials}
            </span>
            <div>
              <h2 className="state-box-title" style={{ fontSize: '1.2rem' }}>
                {user?.name || 'Developer'}
              </h2>
              <p className="input-hint" style={{ fontSize: '0.9rem' }}>
                {user?.email || 'No email available'}
              </p>
            </div>
          </div>

          <div className="fix-card-actions">
            <Link to="/my-fixes" className="btn btn-secondary btn-compact">
              <Bookmark size={15} aria-hidden="true" />
              My Fixes
            </Link>
            <Link to="/fixes/new" className="btn btn-primary btn-compact">
              <PlusCircle size={15} aria-hidden="true" />
              New Fix
            </Link>
            <Button variant="secondary" className="btn-compact" onClick={logout}>
              <LogOut size={15} aria-hidden="true" />
              Logout
            </Button>
          </div>
        </div>

        <div className="profile-meta-list">
          <div>
            <p className="profile-meta-label">Full name</p>
            <p className="profile-meta-value">{user?.name || 'Developer'}</p>
          </div>
          <div>
            <p className="profile-meta-label">Email address</p>
            <p className="profile-meta-value">{user?.email || 'Unavailable'}</p>
          </div>
          <div>
            <p className="profile-meta-label">Member since</p>
            <p className="profile-meta-value">
              {user?.createdAt ? formatDate(user.createdAt) : 'Unavailable'}
            </p>
          </div>
        </div>
      </article>

      <section aria-labelledby="contributions-heading">
        <h2 id="contributions-heading" className="chart-title" style={{ marginBottom: '0.75rem' }}>
          Your Contributions
        </h2>

        {isLoadingStats && <Loader label="Loading contribution summary..." />}

        {!isLoadingStats && statsError && (
          <ErrorState
            title="Unable to load contribution summary"
            message={statsError}
            onRetry={loadContributions}
          />
        )}

        {!isLoadingStats && !statsError && (
          <>
            <div className="profile-stats-grid">
              <StatCard
                label="Authored Fixes"
                value={authoredCount}
                icon={Wrench}
                note="Fixes created by your account"
              />
              <StatCard
                label="Received Upvotes"
                value={receivedUpvotes}
                icon={ThumbsUp}
                note="Upvotes received on your authored fixes (not votes you cast)"
              />
            </div>

            <p className="input-hint" style={{ marginTop: '0.75rem' }}>
              Contribution statistics are derived client-side from GET /api/fixes and are limited to the returned dataset.
            </p>
          </>
        )}
      </section>
    </section>
  );
}
