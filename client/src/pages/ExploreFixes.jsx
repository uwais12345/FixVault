import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PlusCircle, RotateCcw } from 'lucide-react';
import { fetchFixes, searchFixes } from '../api/fixesApi';
import Button from '../components/common/Button';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import Loader from '../components/common/Loader';
import FixCard from '../components/fixes/FixCard';
import SearchBar from '../components/fixes/SearchBar';
import { extractUniqueTags, getUpvoteCount } from '../utils/fixHelpers';
import { VALIDATION_LIMITS } from '../utils/validation';

function compareByDateDesc(a, b) {
  const diff = new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime();
  if (diff !== 0) return diff;
  return String(b?._id || '').localeCompare(String(a?._id || ''));
}

export default function ExploreFixes() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeQuery = (searchParams.get('q') || '').trim();

  const [fixes, setFixes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [severityFilter, setSeverityFilter] = useState('all');
  const [environmentFilter, setEnvironmentFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [sortBy, setSortBy] = useState(activeQuery ? 'relevance' : 'newest');

  const abortRef = useRef(null);
  const requestIdRef = useRef(0);
  const prevQueryRef = useRef(activeQuery);

  useEffect(() => {
    if (prevQueryRef.current !== activeQuery) {
      setSortBy(activeQuery ? 'relevance' : 'newest');
      prevQueryRef.current = activeQuery;
    }
  }, [activeQuery]);

  const loadFixes = useCallback(async (queryToLoad) => {
    const requestId = ++requestIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (queryToLoad.length > VALIDATION_LIMITS.SEARCH_MAX) {
      setFixes([]);
      setError(`Search query must be ${VALIDATION_LIMITS.SEARCH_MAX} characters or fewer.`);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const results = queryToLoad
        ? await searchFixes(queryToLoad, { signal: controller.signal })
        : await fetchFixes({ signal: controller.signal });

      if (requestId !== requestIdRef.current) return;
      setFixes(Array.isArray(results) ? results : []);
      setIsLoading(false);
    } catch (err) {
      if (err?.isCanceled || requestId !== requestIdRef.current) return;
      setError(err?.message || 'Unable to load fixes right now.');
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFixes(activeQuery);
    return () => {
      abortRef.current?.abort();
    };
  }, [activeQuery, reloadNonce, loadFixes]);

  function handleSearch(nextQuery) {
    setSearchParams({ q: nextQuery });
  }

  function handleClearSearch() {
    if (searchParams.has('q')) {
      setSearchParams({});
    }
  }

  function handleResetFilters() {
    setSeverityFilter('all');
    setEnvironmentFilter('all');
    setTagFilter('all');
    setSortBy(activeQuery ? 'relevance' : 'newest');
  }

  const availableTags = useMemo(() => extractUniqueTags(fixes), [fixes]);

  const hasActiveFilters =
    severityFilter !== 'all' ||
    environmentFilter !== 'all' ||
    tagFilter !== 'all';

  const displayedFixes = useMemo(() => {
    const filtered = fixes.filter((fix) => {
      if (severityFilter !== 'all' && fix?.severity !== severityFilter) {
        return false;
      }
      if (environmentFilter !== 'all' && fix?.environment !== environmentFilter) {
        return false;
      }
      if (tagFilter !== 'all') {
        const fixTags = Array.isArray(fix?.tags)
          ? fix.tags.map((t) => (typeof t === 'string' ? t.trim() : ''))
          : [];
        if (!fixTags.includes(tagFilter)) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === 'relevance' && activeQuery) {
      return filtered;
    }

    const sorted = [...filtered];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => compareByDateDesc(b, a));
    } else if (sortBy === 'upvotes') {
      sorted.sort((a, b) => {
        const voteDiff = getUpvoteCount(b) - getUpvoteCount(a);
        if (voteDiff !== 0) return voteDiff;
        return compareByDateDesc(a, b);
      });
    } else {
      sorted.sort(compareByDateDesc);
    }

    return sorted;
  }, [fixes, severityFilter, environmentFilter, tagFilter, sortBy, activeQuery]);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Explore Fixes</h1>
          <p className="page-subtitle">
            Browse community solutions or search with MongoDB text search across titles, errors, and tags.
          </p>
        </div>

        <Link to="/fixes/new" className="btn btn-primary">
          <PlusCircle size={18} aria-hidden="true" />
          New Fix
        </Link>
      </div>

      <div className="card explore-controls">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <SearchBar
              id="explore-search-input"
              value={activeQuery}
              onSearch={handleSearch}
              onClear={handleClearSearch}
              placeholder="Search by error message, title, or tag (e.g. cors policy)..."
              label="Search fixes"
            />
          </div>
          {activeQuery && (
            <Button variant="secondary" onClick={handleClearSearch}>
              Clear search
            </Button>
          )}
        </div>

        <div className="filter-toolbar">
          <div className="filter-field">
            <label htmlFor="filter-severity">Severity</label>
            <select
              id="filter-severity"
              className="input-field"
              value={severityFilter}
              onChange={(event) => setSeverityFilter(event.target.value)}
            >
              <option value="all">All</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-environment">Environment</label>
            <select
              id="filter-environment"
              className="input-field"
              value={environmentFilter}
              onChange={(event) => setEnvironmentFilter(event.target.value)}
            >
              <option value="all">All</option>
              <option value="dev">Development</option>
              <option value="staging">Staging</option>
              <option value="prod">Production</option>
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="filter-tag">Tag</label>
            <select
              id="filter-tag"
              className="input-field"
              value={tagFilter}
              onChange={(event) => setTagFilter(event.target.value)}
            >
              <option value="all">All tags</option>
              {availableTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field">
            <label htmlFor="sort-fixes">Sort by</label>
            <select
              id="sort-fixes"
              className="input-field"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              {activeQuery && <option value="relevance">Relevance</option>}
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="upvotes">Most upvoted</option>
            </select>
          </div>

          <Button
            variant="secondary"
            onClick={handleResetFilters}
            disabled={!hasActiveFilters && sortBy === (activeQuery ? 'relevance' : 'newest')}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Reset
          </Button>
        </div>

        <p className="input-hint">
          Filters and sorting run client-side on loaded results (server pagination is not implemented). MongoDB text search matches whole/stemmed tokens rather than arbitrary substrings.
        </p>
      </div>

      {isLoading && <Loader label={activeQuery ? 'Searching fixes...' : 'Loading fixes...'} />}

      {!isLoading && error && (
        <ErrorState
          title="Unable to load fixes"
          message={error}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      )}

      {!isLoading && !error && fixes.length === 0 && !activeQuery && (
        <EmptyState
          title="No fixes saved yet"
          message="The knowledge base is currently empty. Add the first documented bug fix."
          action={(
            <Link to="/fixes/new" className="btn btn-primary">
              <PlusCircle size={16} aria-hidden="true" />
              Create first fix
            </Link>
          )}
        />
      )}

      {!isLoading && !error && fixes.length === 0 && activeQuery && (
        <EmptyState
          title="No search results found"
          message={`No fixes matched "${activeQuery}". Try different keywords or clear the search to browse all fixes.`}
          action={(
            <Button variant="secondary" onClick={handleClearSearch}>
              Clear search
            </Button>
          )}
        />
      )}

      {!isLoading && !error && fixes.length > 0 && displayedFixes.length === 0 && (
        <EmptyState
          title="No fixes match your filters"
          message="Try adjusting or resetting the severity, environment, or tag filters."
          action={(
            <Button variant="secondary" onClick={handleResetFilters}>
              Reset filters
            </Button>
          )}
        />
      )}

      {!isLoading && !error && displayedFixes.length > 0 && (
        <>
          <div className="explore-meta-bar">
            <span>
              Showing <strong>{displayedFixes.length}</strong> of <strong>{fixes.length}</strong>{' '}
              {fixes.length === 1 ? 'fix' : 'fixes'}
              {activeQuery ? ` for "${activeQuery}"` : ''}
            </span>
          </div>

          <div className="fixes-grid">
            {displayedFixes.map((fix) => (
              <FixCard key={fix._id} fix={fix} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
