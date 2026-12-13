import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, ThumbsUp, User } from 'lucide-react';
import { getAuthorName } from '../../utils/authHelpers';
import { formatDate } from '../../utils/formatDate';
import { formatEnvironmentLabel, getUpvoteCount, truncateText } from '../../utils/fixHelpers';
import SeverityBadge from '../common/SeverityBadge';

export default function FixCard({ fix, actions = null }) {
  const fixId = fix?._id || fix?.id || '';
  const tags = Array.isArray(fix?.tags) ? fix.tags.filter((tag) => typeof tag === 'string' && tag.trim()) : [];
  const upvoteCount = getUpvoteCount(fix);
  const authorName = getAuthorName(fix?.author);
  const errorPreview = truncateText(fix?.errorMessage, 160);

  return (
    <article className="card fix-card">
      <div className="fix-card-header">
        <div className="fix-card-badges">
          <SeverityBadge severity={fix?.severity} />
          <span className="badge">{formatEnvironmentLabel(fix?.environment)}</span>
        </div>

        <h2 className="fix-card-title">
          <Link to={`/fixes/${fixId}`}>{fix?.title || 'Untitled fix'}</Link>
        </h2>

        {errorPreview && (
          <pre className="code-block fix-card-preview">{errorPreview}</pre>
        )}

        {tags.length > 0 && (
          <div className="tag-list" aria-label="Technology tags">
            {tags.map((tag) => (
              <span key={tag} className="tag-chip">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <footer className="fix-card-footer">
        <div className="fix-card-meta">
          <span className="fix-card-stat">
            <User size={14} aria-hidden="true" />
            <span>{authorName}</span>
          </span>
          <span className="fix-card-stat">
            <ThumbsUp size={14} aria-hidden="true" />
            <span>{upvoteCount} {upvoteCount === 1 ? 'upvote' : 'upvotes'}</span>
          </span>
          <span className="fix-card-stat">
            <Calendar size={14} aria-hidden="true" />
            <span>{formatDate(fix?.createdAt)}</span>
          </span>
        </div>

        <div className="fix-card-actions">
          {actions}
          <Link to={`/fixes/${fixId}`} className="btn btn-secondary btn-compact">
            View Fix
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </footer>
    </article>
  );
}
