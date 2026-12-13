import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Pencil, PlusCircle, Trash2 } from 'lucide-react';
import { deleteFix, fetchFixes } from '../api/fixesApi';
import Button from '../components/common/Button';
import ConfirmDialog from '../components/common/ConfirmDialog';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import Loader from '../components/common/Loader';
import FixCard from '../components/fixes/FixCard';
import { useAuth } from '../hooks/useAuth';
import { getAuthorId, getUserId } from '../utils/authHelpers';

export default function MyFixes() {
  const { user } = useAuth();
  const location = useLocation();

  const [allFixes, setAllFixes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusNotice, setStatusNotice] = useState(() => location.state?.notice || '');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const abortRef = useRef(null);
  const requestIdRef = useRef(0);

  const loadMyFixes = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError('');

    try {
      const fixes = await fetchFixes({ signal: controller.signal });
      if (requestId !== requestIdRef.current) return;
      setAllFixes(Array.isArray(fixes) ? fixes : []);
      setIsLoading(false);
    } catch (err) {
      if (err?.isCanceled || requestId !== requestIdRef.current) return;
      setError(err?.message || 'Unable to load your fixes.');
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMyFixes();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadMyFixes]);

  const currentUserId = getUserId(user);
  const myFixes = useMemo(
    () =>
      allFixes.filter(
        (fix) => Boolean(currentUserId) && getAuthorId(fix?.author) === currentUserId,
      ),
    [allFixes, currentUserId],
  );

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) return;
    setDeleteError('');
    setIsDeleting(true);

    try {
      const deletedTitle = deleteTarget.title;
      await deleteFix(deleteTarget._id);
      setDeleteTarget(null);
      setIsDeleting(false);
      setStatusNotice(`"${deletedTitle}" was deleted.`);
      await loadMyFixes();
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete fix. Please try again.');
      setIsDeleting(false);
    }
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Fixes</h1>
          <p className="page-subtitle">
            Manage bug fixes authored by your account ({myFixes.length}{' '}
            {myFixes.length === 1 ? 'fix' : 'fixes'}).
          </p>
        </div>

        <Link to="/fixes/new" className="btn btn-primary">
          <PlusCircle size={18} aria-hidden="true" />
          New Fix
        </Link>
      </div>

      <p className="input-hint" style={{ marginBottom: '1rem' }}>
        Filtered client-side from GET /api/fixes (no server-side author filter or pagination). The backend remains the authoritative check on edits and deletions.
      </p>

      {statusNotice && (
        <div className="alert alert--success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{statusNotice}</span>
        </div>
      )}

      {isLoading && <Loader label="Loading your fixes..." />}

      {!isLoading && error && (
        <ErrorState
          title="Unable to load your fixes"
          message={error}
          onRetry={loadMyFixes}
        />
      )}

      {!isLoading && !error && myFixes.length === 0 && (
        <EmptyState
          title="You have not documented any fixes yet"
          message="Create your first fix to build your personal reference vault."
          action={(
            <Link to="/fixes/new" className="btn btn-primary">
              <PlusCircle size={16} aria-hidden="true" />
              Create your first fix
            </Link>
          )}
        />
      )}

      {!isLoading && !error && myFixes.length > 0 && (
        <div className="fixes-grid">
          {myFixes.map((fix) => (
            <FixCard
              key={fix._id}
              fix={fix}
              actions={(
                <>
                  <Link
                    to={`/fixes/${fix._id}/edit`}
                    className="btn btn-secondary btn-compact"
                    aria-label={`Edit ${fix.title}`}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    Edit
                  </Link>
                  <Button
                    variant="danger"
                    className="btn-compact"
                    aria-label={`Delete ${fix.title}`}
                    onClick={() => {
                      setDeleteError('');
                      setDeleteTarget(fix);
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete
                  </Button>
                </>
              )}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete fix?"
        message={`Are you sure you want to permanently delete "${deleteTarget?.title || 'this fix'}"? This cannot be undone, and associated comments are removed by the backend using sequential non-transactional cleanup.`}
        error={deleteError}
        confirmLabel="Delete Fix"
        cancelLabel="Cancel"
        isBusy={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteError('');
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
