import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { fetchFixById, updateFix } from '../api/fixesApi';
import ErrorState from '../components/common/ErrorState';
import Loader from '../components/common/Loader';
import FixForm from '../components/fixes/FixForm';
import { useAuth } from '../hooks/useAuth';
import { getAuthorId, getUserId } from '../utils/authHelpers';

export default function EditFix() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [fix, setFix] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const abortRef = useRef(null);
  const requestIdRef = useRef(0);

  const loadFix = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);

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
    };
  }, [loadFix]);

  async function handleUpdate(payload) {
    if (isSubmitting) return;

    setServerError('');
    setServerFieldErrors({});
    setIsSubmitting(true);

    try {
      const updated = await updateFix(id, payload);
      navigate(`/fixes/${updated?._id || id}`, {
        replace: true,
        state: { notice: 'Fix updated successfully.' },
      });
    } catch (error) {
      setServerFieldErrors(error?.fieldErrors || {});
      setServerError(error?.message || 'Unable to update fix. Please try again.');
      setIsSubmitting(false);
    }
  }

  const currentUserId = getUserId(user);
  const authorId = getAuthorId(fix?.author);
  const isOwner = Boolean(fix && currentUserId && authorId && currentUserId === authorId);

  return (
    <section>
      <div className="page-header">
        <div>
          <Link to={`/fixes/${id}`} className="btn btn-ghost btn-compact" style={{ marginBottom: '0.5rem', paddingLeft: 0 }}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Fix Details
          </Link>
          <h1 className="page-title">Edit Fix</h1>
          <p className="page-subtitle">Update the title, technical details, environment, severity, or tags.</p>
        </div>
      </div>

      {isLoading && <Loader label="Loading fix for editing..." />}

      {!isLoading && loadError && (
        <ErrorState
          title={loadError.status === 404 ? 'Fix not found' : 'Unable to load fix'}
          message={loadError.message || 'Could not load this fix.'}
          onRetry={loadError.status === 400 || loadError.status === 404 ? undefined : loadFix}
          secondaryAction={{
            label: 'Back to Explore Fixes',
            onClick: () => navigate('/fixes'),
          }}
        />
      )}

      {!isLoading && !loadError && fix && !isOwner && (
        <div className="state-box state-box--error" role="alert">
          <span className="state-box-icon" aria-hidden="true">
            <ShieldAlert size={22} />
          </span>
          <h2 className="state-box-title">Forbidden (403) — Edit not allowed</h2>
          <p className="state-box-message">
            Only the original author can edit this fix. Backend authorization also enforces this restriction.
          </p>
          <Link to={`/fixes/${id}`} className="btn btn-secondary">
            Return to Fix Details
          </Link>
        </div>
      )}

      {!isLoading && !loadError && fix && isOwner && (
        <FixForm
          key={fix._id}
          initialValues={fix}
          submitLabel="Save Changes"
          submittingLabel="Saving..."
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          isSubmitting={isSubmitting}
          onSubmit={handleUpdate}
          onCancel={() => navigate(`/fixes/${id}`)}
        />
      )}
    </section>
  );
}
