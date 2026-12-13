export default function BrandLogo({ showTagline = false }) {
  return (
    <span className="brand-logo">
      <span className="brand-mark" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2.5L4.5 5.8V11.8C4.5 16.9 7.7 21.4 12 22.6C16.3 21.4 19.5 16.9 19.5 11.8V5.8L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 10.2L7.5 12.2L9.5 14.2M14.5 10.2L16.5 12.2L14.5 14.2M12.9 9L11.1 15.4"
            stroke="#F8FAFC"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="brand-text">
        <span className="brand-name">FixVault</span>
        {showTagline && (
          <span className="brand-tagline">Fix it once, never debug it twice.</span>
        )}
      </span>
    </span>
  );
}
