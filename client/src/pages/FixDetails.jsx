import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Pencil,
  Trash2,
  User,
} from 'lucide-react';
import { deleteFix, fetchFixById } from '../api/fixesApi';
import Button from '../components/common/Button';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ErrorState from '../components/common/ErrorState';
import Loader from '../components/common/Loader';
import SeverityBadge from '../components/common/SeverityBadge';
import CommentSection from '../components/fixes/CommentSection';
import UpvoteButton from '../components/fixes/UpvoteButton';
import { useAuth } from '../hooks/useAuth';
import { getAuthorId, getAuthorName, getUserId } from '../utils/authHelpers';
import { formatDate } from '../utils/formatDate';
import { formatEnvironmentLabel, getUpvoteCount, hasUserUpvoted } from '../utils/fixHelpers';

export default function FixDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [fix, setFix] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [copyState, setCopyState] = useState({ target: '', status: '', message: '' });
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const abortRef = useRef(null);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef(null);

  const notice = location.state?.notice || '';

  const loadFix = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);
    setIsDeleteOpen(false);
    setDeleteError('');
    setCopyState({ target: '', status: '', message: '' });

    try {
      const data = await fetchFixById(id, { signal: controller.signal });
      if (requestId !== requestIdRef.current) return;
      setFix(data);
      setIsLoading(false);
    } catch (error) {
      if (error?.isCanceled || requestId !== requestIdRef.current) return;
      setLoadError(error);
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadFix();
    return () => {
      abortRef.current?.abort();
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, [loadFix]);

  async function handleCopy(targetKey, text) {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }

    if (!navigator?.clipboard?.writeText) {
      setCopyState({
        target: targetKey,
        status: 'error',
        message: 'Clipboard API unavailable. Select the text below and copy manually (Ctrl+C / Cmd+C).',
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(text || '');
      setCopyState({
        target: targetKey,
        status: 'copied',
        message: 'Copied to clipboard.',
      });
      copyTimerRef.current = setTimeout(() => {
        setCopyState({ target: '', status: '', message: '' });
      }, 2500);
    } catch {
      setCopyState({
        target: targetKey,
        status: 'error',
        message: 'Clipboard permission denied. Select the text below and copy manually (Ctrl+C / Cmd+C).',
      });
    }
  }

  async function handleConfirmDelete() {
    if (isDeleting) return;
    setDeleteError('');
    setIsDeleting(true);

    try {
      await deleteFix(id);
      navigate('/my-fixes', {
        replace: true,
        state: { notice: `"${fix?.title || 'Fix'}" was deleted.` },
      });
    } catch (error) {
      setDeleteError(error?.message || 'Unable to delete fix. Please try again.');
      setIsDeleting(false);
    }
  }

  const currentUserId = getUserId(user);
  const authorId = getAuthorId(fix?.author);
  const isOwner = Boolean(fix && currentUserId && authorId && currentUserId === authorId);
  const tags = Array.isArray(fix?.tags) ? fix.tags.filter((t) => typeof t === 'string' && t.trim()) : [];
  const upvoteCount = getUpvoteCount(fix);
  const userHasUpvoted = hasUserUpvoted(fix, currentUserId);

  return (
    <section className="fix-details-stack">
      <div className="fix-details-topbar">
        <Link to="/fixes" className="btn btn-ghost btn-compact" style={{ paddingLeft: 0 }}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Explore Fixes
        </Link>

        {isOwner && (
          <div className="fix-details-owner-actions">
            <Link to={`/fixes/${fix._id}/edit`} className="btn btn-secondary btn-compact">
              <Pencil size={15} aria-hidden="true" />
              Edit
            </Link>
            <Button
              variant="danger"
              className="btn-compact"
              onClick={() => {
                setDeleteError('');
                setIsDeleteOpen(true);
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
              Delete
            </Button>
          </div>
        )}
      </div>

      {notice && (
        <div className="alert alert--success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{notice}</span>
        </div>
      )}

      {isLoading && <Loader label="Loading fix details..." />}

      {!isLoading && loadError && (
        <ErrorState
          title={loadError.status === 404 ? 'Fix not found' : 'Unable to load fix'}
          message={loadError.message || 'Could not load fix details.'}
          onRetry={loadError.status === 400 || loadError.status === 404 ? undefined : loadFix}
          secondaryAction={{
            label: 'Explore Fixes',
            onClick: () => navigate('/fixes'),
          }}
        />
      )}

      {!isLoading && !loadError && fix && (
        <>
          <article className="card">
            <div className="fix-card-badges" style={{ marginBottom: '0.75rem' }}>
              <SeverityBadge severity={fix.severity} />
              <span className="badge">{formatEnvironmentLabel(fix.environment)}</span>
            </div>

            <h1 className="page-title" style={{ marginBottom: '0.85rem' }}>
              {fix.title}
            </h1>

            {tags.length > 0 && (
              <div className="tag-list" aria-label="Technology tags" style={{ marginBottom: '1rem' }}>
                {tags.map((tag) => (
                  <span key={tag} className="tag-chip">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="fix-details-topbar" style={{ gap: '1rem' }}>
              <div className="fix-card-meta">
                <span className="fix-card-stat">
                  <User size={15} aria-hidden="true" />
                  <span>{getAuthorName(fix.author)}</span>
                </span>
                <span className="fix-card-stat">
                  <Calendar size={15} aria-hidden="true" />
                  <span>{formatDate(fix.createdAt)}</span>
                </span>
              </div>

              <UpvoteButton
                fixId={fix._id}
                initialCount={upvoteCount}
                initialHasUpvoted={userHasUpvoted}
                currentUserId={currentUserId}
                onFixReconciled={setFix}
              />
            </div>
          </article>

          <article className="card">
            <div className="fix-details-section-header">
              <h2 className="fix-details-section-title">Error message</h2>
              <Button
                variant="secondary"
                className="btn-compact"
                aria-label="Copy error message"
                onClick={() => handleCopy('errorMessage', fix.errorMessage)}
              >
                {copyState.target === 'errorMessage' && copyState.status === 'copied' ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Copy size={14} aria-hidden="true" />
                )}
                {copyState.target === 'errorMessage' && copyState.status === 'copied'
                  ? 'Copied!'
                  : 'Copy error'}
              </Button>
            </div>
            {copyState.target === 'errorMessage' && copyState.message && (
              <p
                className={copyState.status === 'error' ? 'input-error' : 'input-hint'}
                role={copyState.status === 'error' ? 'alert' : 'status'}
                style={{ marginBottom: '0.6rem' }}
              >
                {copyState.message}
              </p>
            )}
            <pre className="code-block" style={{ margin: 0 }}>
              {fix.errorMessage}
            </pre>
          </article>

          <article className="card">
            <div className="fix-details-section-header">
              <h2 className="fix-details-section-title">Root cause</h2>
            </div>
            <p className="fix-prose">{fix.rootCause}</p>
          </article>

          <article className="card">
            <div className="fix-details-section-header">
              <h2 className="fix-details-section-title">Solution</h2>
              <Button
                variant="secondary"
                className="btn-compact"
                aria-label="Copy solution"
                onClick={() => handleCopy('solution', fix.solution)}
              >
                {copyState.target === 'solution' && copyState.status === 'copied' ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Copy size={14} aria-hidden="true" />
                )}
                {copyState.target === 'solution' && copyState.status === 'copied'
                  ? 'Copied!'
                  : 'Copy solution'}
              </Button>
            </div>
            {copyState.target === 'solution' && copyState.message && (
              <p
                className={copyState.status === 'error' ? 'input-error' : 'input-hint'}
                role={copyState.status === 'error' ? 'alert' : 'status'}
                style={{ marginBottom: '0.6rem' }}
              >
                {copyState.message}
              </p>
            )}
            <pre className="code-block" style={{ margin: 0 }}>
              {fix.solution}
            </pre>
          </article>

          <CommentSection fixId={fix._id} />

          <ConfirmDialog
            open={isDeleteOpen}
            title="Delete fix?"
            message={`Are you sure you want to permanently delete "${fix.title}"? This cannot be undone, and associated comments are removed by the backend using sequential non-transactional cleanup.`}
            error={deleteError}
            confirmLabel="Delete Fix"
            cancelLabel="Cancel"
            isBusy={isDeleting}
            onConfirm={handleConfirmDelete}
            onCancel={() => setIsDeleteOpen(false)}
          />
        </>
      )}
    </section>
  );
}
