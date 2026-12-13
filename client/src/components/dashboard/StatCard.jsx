export default function StatCard({ label, value, icon: Icon, note }) {
  const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;

  return (
    <article className="card stat-card">
      <div className="stat-card-header">
        <span>{label}</span>
        {Icon && (
          <span className="stat-card-icon" aria-hidden="true">
            <Icon size={18} />
          </span>
        )}
      </div>
      <div className="stat-card-value">{safeValue}</div>
      {note && <p className="stat-card-note">{note}</p>}
    </article>
  );
}
