import { Link } from 'react-router-dom';
import { ThumbsUp } from 'lucide-react';
import SeverityBadge from '../common/SeverityBadge';

export default function TopFixes({ fixes = [] }) {
  const items = Array.isArray(fixes) ? fixes : [];

  return (
    <section className="card" aria-labelledby="top-fixes-heading">
      <div className="page-header" style={{ marginBottom: '1rem' }}>
        <h2 id="top-fixes-heading" className="chart-title">
          Trending Fixes
        </h2>
        <Link to="/fixes" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
          View all
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="input-hint">No trending fixes yet.</p>
      ) : (
        <ul className="fix-summary-list">
          {items.map((fix) => {
            const count = Number(fix?.upvoteCount) || 0;
            const tags = Array.isArray(fix?.tags) ? fix.tags.filter((t) => typeof t === 'string' && t.trim()) : [];
            return (
              <li key={fix._id} className="fix-summary-item">
                <div className="fix-summary-top">
                  <Link to={`/fixes/${fix._id}`} className="fix-summary-link">
                    {fix.title}
                  </Link>
                  <SeverityBadge severity={fix.severity} />
                </div>

                <div className="fix-summary-meta">
                  <span className="fix-card-stat">
                    <ThumbsUp size={13} aria-hidden="true" />
                    <span>{count} {count === 1 ? 'upvote' : 'upvotes'}</span>
                  </span>
                  {tags.map((tag) => (
                    <span key={tag} className="tag-chip">
                      {tag}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
