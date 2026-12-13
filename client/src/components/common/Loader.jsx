export default function Loader({ label = 'Loading...' }) {
  return (
    <div className="loader-box" role="status" aria-live="polite">
      <div className="loader-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
