import { Link } from 'react-router-dom';
import { Calendar } from 'lucide-react';
import { formatDate } from '../../utils/formatDate';
import SeverityBadge from '../common/SeverityBadge';

export default function RecentFixes({ fixes = [] }) {
  const items = Array.isArray(fixes) ? fixes : [];

  return (
    <section className="card" aria-labelledby="recent-fixes-heading">
      <div className="page-header" style={{ marginBottom: '1rem' }}>
        <h2 id="recent-fixes-heading" className="chart-title">
          Recent Fixes
        </h2>
        <Link to="/fixes" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
          Explore all
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="input-hint">No fixes added yet.</p>
      ) : (
        <ul className="fix-summary-list">
          {items.map((fix) => {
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
                    <Calendar size={13} aria-hidden="true" />
                    <span>{formatDate(fix.createdAt)}</span>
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
