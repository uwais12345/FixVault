import { AlertTriangle, RefreshCw } from 'lucide-react';
import Button from './Button';

export default function ErrorState({
  title = 'Something went wrong',
  message = 'An unexpected error occurred.',
  onRetry,
  secondaryAction,
}) {
  return (
    <div className="state-box state-box--error" role="alert">
      <span className="state-box-icon" aria-hidden="true">
        <AlertTriangle size={22} />
      </span>
      <h2 className="state-box-title">{title}</h2>
      <p className="state-box-message">{message}</p>
      {(onRetry || secondaryAction) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.5rem' }}>
          {onRetry && (
            <Button variant="primary" onClick={onRetry}>
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </Button>
          )}
          {secondaryAction && (
            <Button variant="secondary" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
