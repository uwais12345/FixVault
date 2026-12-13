import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { parseTagsInput, VALIDATION_LIMITS } from '../../utils/validation';
import Button from '../common/Button';
import Input from '../common/Input';

const VALID_ENVIRONMENTS = ['dev', 'staging', 'prod'];
const VALID_SEVERITIES = ['low', 'medium', 'high'];

export default function FixForm({
  initialValues = null,
  submitLabel = 'Save Fix',
  submittingLabel = 'Saving...',
  serverError = '',
  serverFieldErrors = {},
  isSubmitting = false,
  onSubmit,
  onCancel,
}) {
  const [title, setTitle] = useState(initialValues?.title || '');
  const [errorMessage, setErrorMessage] = useState(initialValues?.errorMessage || '');
  const [rootCause, setRootCause] = useState(initialValues?.rootCause || '');
  const [solution, setSolution] = useState(initialValues?.solution || '');
  const [environment, setEnvironment] = useState(initialValues?.environment || 'dev');
  const [severity, setSeverity] = useState(initialValues?.severity || 'medium');
  const [tagsInput, setTagsInput] = useState(
    Array.isArray(initialValues?.tags) ? initialValues.tags.join(', ') : '',
  );
  const [localErrors, setLocalErrors] = useState({});

  function clearFieldError(field) {
    if (localErrors[field]) {
      setLocalErrors((prev) => ({ ...prev, [field]: '' }));
    }
  }

  function validateForm() {
    const errors = {};
    const trimmedTitle = title.trim();
    const trimmedError = errorMessage.trim();
    const trimmedCause = rootCause.trim();
    const trimmedSolution = solution.trim();

    if (!trimmedTitle) {
      errors.title = 'Title is required.';
    } else if (trimmedTitle.length > VALIDATION_LIMITS.TITLE_MAX) {
      errors.title = `Title must be ${VALIDATION_LIMITS.TITLE_MAX} characters or fewer.`;
    }

    if (!trimmedError) {
      errors.errorMessage = 'Error message is required.';
    } else if (trimmedError.length > VALIDATION_LIMITS.TEXT_MAX) {
      errors.errorMessage = `Error message must be ${VALIDATION_LIMITS.TEXT_MAX} characters or fewer.`;
    }

    if (!trimmedCause) {
      errors.rootCause = 'Root cause is required.';
    } else if (trimmedCause.length > VALIDATION_LIMITS.TEXT_MAX) {
      errors.rootCause = `Root cause must be ${VALIDATION_LIMITS.TEXT_MAX} characters or fewer.`;
    }

    if (!trimmedSolution) {
      errors.solution = 'Solution is required.';
    } else if (trimmedSolution.length > VALIDATION_LIMITS.TEXT_MAX) {
      errors.solution = `Solution must be ${VALIDATION_LIMITS.TEXT_MAX} characters or fewer.`;
    }

    if (!VALID_ENVIRONMENTS.includes(environment)) {
      errors.environment = 'Environment must be dev, staging, or prod.';
    }

    if (!VALID_SEVERITIES.includes(severity)) {
      errors.severity = 'Severity must be low, medium, or high.';
    }

    return errors;
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setLocalErrors(errors);
      return;
    }

    setLocalErrors({});
    onSubmit?.({
      title: title.trim(),
      errorMessage: errorMessage.trim(),
      rootCause: rootCause.trim(),
      solution: solution.trim(),
      environment,
      severity,
      tags: parseTagsInput(tagsInput),
    });
  }

  const fieldError = (field) => localErrors[field] || serverFieldErrors[field] || '';

  return (
    <form className="card fix-form" onSubmit={handleSubmit} noValidate>
      {serverError && (
        <div className="alert alert--error" role="alert">
          <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{serverError}</span>
        </div>
      )}

      <Input
        id="fix-title"
        name="title"
        label="Title"
        type="text"
        placeholder="e.g. CORS policy error on login API"
        hint="Concise summary of the bug (max 160 characters)."
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
          clearFieldError('title');
        }}
        error={fieldError('title')}
        required
        disabled={isSubmitting}
      />

      <div className="input-group">
        <label htmlFor="fix-error-message" className="input-label">
          Error message<span className="input-required" aria-hidden="true">*</span>
        </label>
        <textarea
          id="fix-error-message"
          name="errorMessage"
          rows={4}
          className={`input-field input-textarea input-field--mono ${fieldError('errorMessage') ? 'input-field--error' : ''}`.trim()}
          placeholder="Paste the exact error message or stack snippet..."
          value={errorMessage}
          onChange={(event) => {
            setErrorMessage(event.target.value);
            clearFieldError('errorMessage');
          }}
          aria-invalid={Boolean(fieldError('errorMessage'))}
          aria-describedby={fieldError('errorMessage') ? 'fix-error-message-err' : undefined}
          required
          disabled={isSubmitting}
        />
        {fieldError('errorMessage') && (
          <p id="fix-error-message-err" className="input-error" role="alert">
            {fieldError('errorMessage')}
          </p>
        )}
      </div>

      <div className="input-group">
        <label htmlFor="fix-root-cause" className="input-label">
          Root cause<span className="input-required" aria-hidden="true">*</span>
        </label>
        <textarea
          id="fix-root-cause"
          name="rootCause"
          rows={4}
          className={`input-field input-textarea ${fieldError('rootCause') ? 'input-field--error' : ''}`.trim()}
          placeholder="Explain why the bug occurred..."
          value={rootCause}
          onChange={(event) => {
            setRootCause(event.target.value);
            clearFieldError('rootCause');
          }}
          aria-invalid={Boolean(fieldError('rootCause'))}
          aria-describedby={fieldError('rootCause') ? 'fix-root-cause-err' : undefined}
          required
          disabled={isSubmitting}
        />
        {fieldError('rootCause') && (
          <p id="fix-root-cause-err" className="input-error" role="alert">
            {fieldError('rootCause')}
          </p>
        )}
      </div>

      <div className="input-group">
        <label htmlFor="fix-solution" className="input-label">
          Solution<span className="input-required" aria-hidden="true">*</span>
        </label>
        <textarea
          id="fix-solution"
          name="solution"
          rows={6}
          className={`input-field input-textarea input-field--mono ${fieldError('solution') ? 'input-field--error' : ''}`.trim()}
          placeholder="Document the exact steps, configuration, or code fix..."
          value={solution}
          onChange={(event) => {
            setSolution(event.target.value);
            clearFieldError('solution');
          }}
          aria-invalid={Boolean(fieldError('solution'))}
          aria-describedby={fieldError('solution') ? 'fix-solution-err' : undefined}
          required
          disabled={isSubmitting}
        />
        {fieldError('solution') && (
          <p id="fix-solution-err" className="input-error" role="alert">
            {fieldError('solution')}
          </p>
        )}
      </div>

      <div className="fix-form-row">
        <div className="input-group">
          <label htmlFor="fix-environment" className="input-label">
            Environment<span className="input-required" aria-hidden="true">*</span>
          </label>
          <select
            id="fix-environment"
            name="environment"
            className={`input-field ${fieldError('environment') ? 'input-field--error' : ''}`.trim()}
            value={environment}
            onChange={(event) => {
              setEnvironment(event.target.value);
              clearFieldError('environment');
            }}
            aria-invalid={Boolean(fieldError('environment'))}
            aria-describedby={fieldError('environment') ? 'fix-environment-err' : undefined}
            required
            disabled={isSubmitting}
          >
            <option value="dev">Development (dev)</option>
            <option value="staging">Staging (staging)</option>
            <option value="prod">Production (prod)</option>
          </select>
          {fieldError('environment') && (
            <p id="fix-environment-err" className="input-error" role="alert">
              {fieldError('environment')}
            </p>
          )}
        </div>

        <div className="input-group">
          <label htmlFor="fix-severity" className="input-label">
            Severity<span className="input-required" aria-hidden="true">*</span>
          </label>
          <select
            id="fix-severity"
            name="severity"
            className={`input-field ${fieldError('severity') ? 'input-field--error' : ''}`.trim()}
            value={severity}
            onChange={(event) => {
              setSeverity(event.target.value);
              clearFieldError('severity');
            }}
            aria-invalid={Boolean(fieldError('severity'))}
            aria-describedby={fieldError('severity') ? 'fix-severity-err' : undefined}
            required
            disabled={isSubmitting}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          {fieldError('severity') && (
            <p id="fix-severity-err" className="input-error" role="alert">
              {fieldError('severity')}
            </p>
          )}
        </div>
      </div>

      <Input
        id="fix-tags"
        name="tags"
        label="Technology tags"
        type="text"
        placeholder="e.g. cors, express, react"
        hint="Optional comma-separated keywords. Duplicate or blank entries are removed."
        value={tagsInput}
        onChange={(event) => {
          setTagsInput(event.target.value);
          clearFieldError('tags');
        }}
        error={fieldError('tags')}
        disabled={isSubmitting}
      />

      <div className="fix-form-actions">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
