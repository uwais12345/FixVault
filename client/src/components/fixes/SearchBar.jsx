import { useEffect, useId, useState } from 'react';
import { Search, X } from 'lucide-react';
import { VALIDATION_LIMITS } from '../../utils/validation';
import Button from '../common/Button';

export default function SearchBar({
  value = '',
  onSearch,
  onClear,
  placeholder = 'Search fixes by error message, title, or tag...',
  label = 'Search fixes',
  submitLabel = 'Search',
  compact = false,
  showSubmitButton = true,
  id,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;

  const [inputValue, setInputValue] = useState(value);
  const [error, setError] = useState('');

  useEffect(() => {
    setInputValue(value);
    setError('');
  }, [value]);

  function handleSubmit(event) {
    event.preventDefault();
    const trimmed = inputValue.trim();

    if (!trimmed) {
      setError('Enter a search term.');
      return;
    }

    if (trimmed.length > VALIDATION_LIMITS.SEARCH_MAX) {
      setError(`Search query must be ${VALIDATION_LIMITS.SEARCH_MAX} characters or fewer.`);
      return;
    }

    setError('');
    onSearch?.(trimmed);
  }

  function handleClear() {
    setInputValue('');
    setError('');
    onClear?.();
  }

  return (
    <form
      className={`search-bar ${compact ? 'search-bar--compact' : ''}`.trim()}
      onSubmit={handleSubmit}
      role="search"
      noValidate
    >
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>

      <div className="search-bar-row">
        <div className="search-bar-input-wrap">
          <Search size={16} className="search-bar-icon" aria-hidden="true" />
          <input
            id={inputId}
            type="search"
            className="search-bar-input"
            placeholder={placeholder}
            value={inputValue}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setInputValue(event.target.value);
              if (error) setError('');
            }}
          />
          {inputValue && (
            <button
              type="button"
              className="search-bar-clear"
              aria-label="Clear search input"
              onClick={handleClear}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {showSubmitButton && (
          <Button type="submit" variant="primary" className="search-bar-submit">
            {submitLabel}
          </Button>
        )}
      </div>

      {error && (
        <p id={errorId} className="input-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
