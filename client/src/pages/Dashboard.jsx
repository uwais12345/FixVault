import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  PlusCircle,
  ThumbsUp,
  Users,
  Wrench,
} from 'lucide-react';
import { fetchStats } from '../api/statsApi';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import Loader from '../components/common/Loader';
import EnvironmentChart from '../components/dashboard/EnvironmentChart';
import RecentFixes from '../components/dashboard/RecentFixes';
import SeverityChart from '../components/dashboard/SeverityChart';
import StatCard from '../components/dashboard/StatCard';
import TopFixes from '../components/dashboard/TopFixes';
import TopTagsChart from '../components/dashboard/TopTagsChart';
import SearchBar from '../components/fixes/SearchBar';
import { useAuth } from '../hooks/useAuth';

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const abortRef = useRef(null);
  const requestIdRef = useRef(0);

  const loadStats = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError('');

    try {
      const data = await fetchStats({ signal: controller.signal });
      if (requestId !== requestIdRef.current) return;
      setStats(data);
      setIsLoading(false);
    } catch (err) {
      if (err?.isCanceled || requestId !== requestIdRef.current) return;
      setError(err?.message || 'Unable to load dashboard statistics.');
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadStats]);

  function handleDashboardSearch(query) {
    const params = new URLSearchParams({ q: query });
    navigate(`/fixes?${params.toString()}`);
  }

  const overview = stats?.overview || {};
  const totalFixes = Number(overview.totalFixes) || 0;

  return (
    <section className="dashboard-stack">
      <div className="welcome-card">
        <div className="welcome-copy">
          <h1 className="page-title">
            Welcome back, {user?.name || 'Developer'}
          </h1>
          <p className="page-subtitle">
            Fix it once, never debug it twice. Search past solutions or review community statistics.
          </p>
        </div>

        <div className="welcome-actions">
          <div className="welcome-search-wrap">
            <SearchBar
              id="dashboard-search-input"
              onSearch={handleDashboardSearch}
              placeholder="Search fixes by error or tag..."
              label="Search knowledge base from dashboard"
            />
          </div>
          <Link to="/fixes/new" className="btn btn-primary">
            <PlusCircle size={18} aria-hidden="true" />
            New Fix
          </Link>
        </div>
      </div>

      {isLoading && <Loader label="Loading dashboard statistics..." />}

      {!isLoading && error && (
        <ErrorState
          title="Unable to load dashboard statistics"
          message={error}
          onRetry={loadStats}
        />
      )}

      {!isLoading && !error && stats && (
        <>
          <div className="stats-grid">
            <StatCard
              label="Total Fixes"
              value={overview.totalFixes}
              icon={Wrench}
              note="Documented solutions"
            />
            <StatCard
              label="Total Developers"
              value={overview.totalUsers}
              icon={Users}
              note="Registered contributors"
            />
            <StatCard
              label="Total Upvotes"
              value={overview.totalUpvotes}
              icon={ThumbsUp}
              note="Helpful solution votes"
            />
            <StatCard
              label="Total Comments"
              value={overview.totalComments}
              icon={MessageSquare}
              note="Discussion notes"
            />
          </div>

          {totalFixes === 0 && (
            <EmptyState
              title="Your knowledge base has no fixes yet"
              message="Document your first resolved bug so teammates can search and reuse the fix."
              action={(
                <Link to="/fixes/new" className="btn btn-primary">
                  <PlusCircle size={16} aria-hidden="true" />
                  Create first fix
                </Link>
              )}
            />
          )}

          <div className="charts-grid">
            <SeverityChart data={stats.fixesBySeverity} />
            <EnvironmentChart data={stats.fixesByEnvironment} />
            <TopTagsChart data={stats.topTags} />
          </div>

          <div className="dashboard-lists-grid">
            <TopFixes fixes={stats.topFixes} />
            <RecentFixes fixes={stats.recentFixes} />
          </div>
        </>
      )}
    </section>
  );
}
