import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createFix } from '../api/fixesApi';
import FixForm from '../components/fixes/FixForm';

export default function CreateFix() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleCreate(payload) {
    if (isSubmitting) return;

    setServerError('');
    setServerFieldErrors({});
    setIsSubmitting(true);

    try {
      const created = await createFix(payload);
      navigate(`/fixes/${created._id}`, {
        replace: true,
        state: { notice: 'Fix published successfully.' },
      });
    } catch (error) {
      setServerFieldErrors(error?.fieldErrors || {});
      setServerError(error?.message || 'Unable to publish fix. Please try again.');
      setIsSubmitting(false);
    }
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Document a Bug Fix</h1>
          <p className="page-subtitle">
            Record the exact error message, root cause, and working solution so teammates never debug it twice.
          </p>
        </div>
      </div>

      <FixForm
        submitLabel="Publish Fix"
        submittingLabel="Publishing..."
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        isSubmitting={isSubmitting}
        onSubmit={handleCreate}
        onCancel={() => navigate('/fixes')}
      />
    </section>
  );
}
