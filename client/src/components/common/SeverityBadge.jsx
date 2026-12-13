export default function SeverityBadge({ severity }) {
  const normalized = ['low', 'medium', 'high'].includes(severity) ? severity : 'low';

  return (
    <span className={`badge badge--${normalized}`}>
      {normalized}
    </span>
  );
}
