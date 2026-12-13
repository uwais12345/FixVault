import { Inbox } from 'lucide-react';

export default function EmptyState({
  title = 'Nothing here yet',
  message = 'No matching items were found.',
  action = null,
}) {
  return (
    <div className="state-box" role="status">
      <span className="state-box-icon" aria-hidden="true">
        <Inbox size={22} />
      </span>
      <h2 className="state-box-title">{title}</h2>
      <p className="state-box-message">{message}</p>
      {action}
    </div>
  );
}
