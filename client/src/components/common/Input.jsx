import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function Input({
  label,
  id,
  type = 'text',
  error,
  hint,
  required = false,
  showPasswordToggle = false,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [passwordVisible, setPasswordVisible] = useState(false);

  const isPasswordField = type === 'password' && showPasswordToggle;
  const resolvedType = isPasswordField && passwordVisible ? 'text' : type;
  const errorId = error ? `${inputId}-error` : undefined;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`input-group ${className}`.trim()}>
      {label && (
        <label htmlFor={inputId} className="input-label">
          {label}
          {required && <span className="input-required" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="input-control-wrap">
        <input
          id={inputId}
          type={resolvedType}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`input-field ${error ? 'input-field--error' : ''} ${isPasswordField ? 'input-field--with-action' : ''}`.trim()}
          {...props}
        />
        {isPasswordField && (
          <button
            type="button"
            className="input-action-btn"
            aria-label={passwordVisible ? 'Hide password' : 'Show password'}
            onClick={() => setPasswordVisible((prev) => !prev)}
          >
            {passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {hint && (
        <p id={hintId} className="input-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="input-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
