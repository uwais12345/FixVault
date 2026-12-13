import { useEffect, useRef, useState } from 'react';
import { RefreshCw, ThumbsUp } from 'lucide-react';
import { fetchFixById, toggleFixUpvote } from '../../api/fixesApi';
import { getUpvoteCount, hasUserUpvoted } from '../../utils/fixHelpers';
import Button from '../common/Button';

export default function UpvoteButton({
  fixId,
  initialCount = 0,
  initialHasUpvoted = false,
  currentUserId = '',
  onFixReconciled,
}) {
  const [upvoteCount, setUpvoteCount] = useState(initialCount);
  const [hasUpvoted, setHasUpvoted] = useState(initialHasUpvoted);
  const [isPending, setIsPending] = useState(false);
  const [needsReconciliation, setNeedsReconciliation] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const activeFixIdRef = useRef(fixId);
  const requestEpochRef = useRef(0);

  useEffect(() => {
    activeFixIdRef.current = fixId;
    requestEpochRef.current += 1;
    setUpvoteCount(initialCount);
    setHasUpvoted(initialHasUpvoted);
    setIsPending(false);
    setNeedsReconciliation(false);
    setIsReconciling(false);
    setStatusMessage('');
    setErrorMessage('');
  }, [fixId, initialCount, initialHasUpvoted]);

  async function reconcileFromServer() {
    const targetFixId = fixId;
    const epoch = requestEpochRef.current;

    setIsReconciling(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const freshFix = await fetchFixById(targetFixId);
      if (epoch !== requestEpochRef.current || activeFixIdRef.current !== targetFixId) {
        return false;
      }

      setUpvoteCount(getUpvoteCount(freshFix));
      setHasUpvoted(hasUserUpvoted(freshFix, currentUserId));
      setNeedsReconciliation(false);
      setIsReconciling(false);
      setStatusMessage('Vote state refreshed from server.');
      onFixReconciled?.(freshFix);
      return true;
    } catch (err) {
      if (epoch !== requestEpochRef.current || activeFixIdRef.current !== targetFixId) {
        return false;
      }
      setNeedsReconciliation(true);
      setIsReconciling(false);
      setErrorMessage(
        err?.message || 'Unable to confirm current vote state. Refresh before trying again.',
      );
      return false;
    }
  }

  async function handleToggle() {
    if (isPending || isReconciling || needsReconciliation) return;

    const targetFixId = fixId;
    const epoch = requestEpochRef.current;

    setIsPending(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const result = await toggleFixUpvote(targetFixId);
      if (epoch !== requestEpochRef.current || activeFixIdRef.current !== targetFixId) {
        return;
      }

      setUpvoteCount(Number(result.upvoteCount) || 0);
      setHasUpvoted(Boolean(result.hasUpvoted));
      setIsPending(false);
    } catch (error) {
      if (epoch !== requestEpochRef.current || activeFixIdRef.current !== targetFixId) {
        return;
      }

      setIsPending(false);
      if (error?.isNetworkError) {
        setNeedsReconciliation(true);
        const reconciled = await reconcileFromServer();
        if (reconciled) {
          setStatusMessage('Connection dropped during toggle. Server vote state was refreshed.');
        }
      } else {
        setErrorMessage(error?.message || 'Unable to update upvote. Please try again.');
      }
    }
  }

  return (
    <div className="upvote-wrap">
      <div className="upvote-controls">
        <Button
          type="button"
          variant="secondary"
          className={`btn-compact ${hasUpvoted ? 'btn-upvote--active' : ''}`.trim()}
          aria-pressed={hasUpvoted}
          aria-label={hasUpvoted ? 'Remove upvote' : 'Upvote fix'}
          disabled={isPending || isReconciling || needsReconciliation}
          onClick={handleToggle}
        >
          <ThumbsUp size={15} aria-hidden="true" />
          <span>{hasUpvoted ? 'Upvoted' : 'Upvote'}</span>
          <span aria-label={`${upvoteCount} ${upvoteCount === 1 ? 'upvote' : 'upvotes'}`}>
            ({upvoteCount})
          </span>
        </Button>

        {needsReconciliation && (
          <Button
            type="button"
            variant="secondary"
            className="btn-compact"
            loading={isReconciling}
            onClick={reconcileFromServer}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {isReconciling ? 'Refreshing...' : 'Refresh vote state'}
          </Button>
        )}
      </div>

      {statusMessage && (
        <p className="input-hint" role="status">
          {statusMessage}
        </p>
      )}
      {errorMessage && (
        <p className="input-error" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
