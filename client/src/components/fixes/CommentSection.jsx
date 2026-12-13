import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, MessageSquare, RefreshCw, Send } from 'lucide-react';
import { createFixComment, fetchFixComments } from '../../api/fixesApi';
import { getAuthorName, getUserInitials } from '../../utils/authHelpers';
import { formatDate } from '../../utils/formatDate';
import { VALIDATION_LIMITS } from '../../utils/validation';
import Button from '../common/Button';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import Loader from '../common/Loader';

export default function CommentSection({ fixId }) {
  const [comments, setComments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [text, setText] = useState('');
  const [validationError, setValidationError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [uncertainOutcome, setUncertainOutcome] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const abortRef = useRef(null);
  const loadEpochRef = useRef(0);
  const activeFixIdRef = useRef(fixId);

  const loadComments = useCallback(async () => {
    const targetFixId = fixId;
    const epoch = ++loadEpochRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError('');

    try {
      const data = await fetchFixComments(targetFixId, { signal: controller.signal });
      if (epoch !== loadEpochRef.current || activeFixIdRef.current !== targetFixId) {
        return;
      }
      setComments(Array.isArray(data) ? data : []);
      setUncertainOutcome(false);
      setIsLoading(false);
    } catch (error) {
      if (
        error?.isCanceled ||
        epoch !== loadEpochRef.current ||
        activeFixIdRef.current !== targetFixId
      ) {
        return;
      }
      setLoadError(error?.message || 'Unable to load comments.');
      setIsLoading(false);
    }
  }, [fixId]);

  useEffect(() => {
    activeFixIdRef.current = fixId;
    setComments([]);
    setText('');
    setValidationError('');
    setSubmitError('');
    setUncertainOutcome(false);
    setIsSubmitting(false);

    loadComments();
    return () => {
      abortRef.current?.abort();
    };
  }, [fixId, loadComments]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmed = text.trim();
    if (!trimmed) {
      setValidationError('Comment cannot be empty.');
      return;
    }

    if (trimmed.length > VALIDATION_LIMITS.COMMENT_MAX) {
      setValidationError(
        `Comment must be ${VALIDATION_LIMITS.COMMENT_MAX} characters or fewer.`,
      );
      return;
    }

    const targetFixId = fixId;
    const epoch = loadEpochRef.current;

    setValidationError('');
    setSubmitError('');
    setUncertainOutcome(false);
    setIsSubmitting(true);

    try {
      const created = await createFixComment(targetFixId, { text: trimmed });
      if (epoch !== loadEpochRef.current || activeFixIdRef.current !== targetFixId) {
        return;
      }

      setComments((prev) =>
        prev.some((item) => item._id === created._id) ? prev : [...prev, created],
      );
      setText('');
      setIsSubmitting(false);
    } catch (error) {
      if (activeFixIdRef.current !== targetFixId) {
        return;
      }

      setIsSubmitting(false);
      if (error?.isNetworkError) {
        setUncertainOutcome(true);
        setSubmitError(
          'Connection lost while posting your comment. Refresh comments to check if it was saved before trying again.',
        );
      } else {
        setSubmitError(
          error?.fieldErrors?.text || error?.message || 'Unable to post comment. Please try again.',
        );
      }
    }
  }

  const charCount = text.length;
  const overLimit = charCount > VALIDATION_LIMITS.COMMENT_MAX;

  return (
    <section className="card comment-section" aria-labelledby="comments-heading">
      <div className="fix-details-section-header" style={{ marginBottom: 0 }}>
        <h2 id="comments-heading" className="fix-details-section-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
          <MessageSquare size={18} aria-hidden="true" />
          <span>Comments ({comments.length})</span>
        </h2>
      </div>

      <form className="comment-form" onSubmit={handleSubmit} noValidate>
        <div className="input-group" style={{ marginBottom: 0 }}>
          <label htmlFor="comment-text-input" className="input-label">
            Add a comment
          </label>
          <textarea
            id="comment-text-input"
            name="text"
            rows={3}
            className={`input-field input-textarea ${validationError || overLimit ? 'input-field--error' : ''}`.trim()}
            placeholder="Share notes, alternative causes, or confirmation that this fix worked..."
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (validationError) setValidationError('');
              if (submitError) setSubmitError('');
            }}
            aria-invalid={Boolean(validationError || overLimit)}
            aria-describedby={validationError ? 'comment-text-error' : 'comment-char-count'}
            disabled={isSubmitting}
          />
        </div>

        <div className="comment-form-footer">
          <span
            id="comment-char-count"
            className={`char-counter ${overLimit ? 'char-counter--limit' : ''}`.trim()}
          >
            {charCount} / {VALIDATION_LIMITS.COMMENT_MAX} characters
          </span>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {uncertainOutcome && (
              <Button
                type="button"
                variant="secondary"
                className="btn-compact"
                onClick={loadComments}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Refresh comments
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              className="btn-compact"
              loading={isSubmitting}
            >
              <Send size={14} aria-hidden="true" />
              {isSubmitting ? 'Posting...' : 'Post Comment'}
            </Button>
          </div>
        </div>

        {validationError && (
          <p id="comment-text-error" className="input-error" role="alert">
            {validationError}
          </p>
        )}

        {submitError && (
          <div className="alert alert--error" role="alert" style={{ marginBottom: 0 }}>
            <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{submitError}</span>
          </div>
        )}
      </form>

      {isLoading && <Loader label="Loading comments..." />}

      {!isLoading && loadError && (
        <ErrorState
          title="Unable to load comments"
          message={loadError}
          onRetry={loadComments}
        />
      )}

      {!isLoading && !loadError && comments.length === 0 && (
        <EmptyState
          title="No comments yet"
          message="Be the first developer to share feedback or tips on this fix."
        />
      )}

      {!isLoading && !loadError && comments.length > 0 && (
        <ul className="comment-list">
          {comments.map((comment) => {
            const authorName = getAuthorName(comment.user);
            const initials = getUserInitials(authorName);
            return (
              <li key={comment._id} className="comment-item">
                <div className="comment-header">
                  <span className="comment-author">
                    <span className="avatar-circle" aria-hidden="true">
                      {initials}
                    </span>
                    <span>{authorName}</span>
                  </span>
                  <span className="comment-date">{formatDate(comment.createdAt)}</span>
                </div>
                <p className="comment-text">{comment.text}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
