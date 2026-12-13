import { SEVERITY_LABELS } from '../../utils/fixHelpers';

export default function SeverityBadge({ severity }) {
  const normalized = ['low', 'medium', 'high'].includes(severity) ? severity : 'low';

  return (
    <span className={`badge badge--${normalized}`}>
      {SEVERITY_LABELS[normalized]}
    </span>
  );
}
