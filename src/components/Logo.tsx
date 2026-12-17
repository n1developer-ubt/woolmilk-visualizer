/** app mark: three source streams merging into one sink. Same drawing as public/favicon.svg. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="64" height="64" rx="14" fill="#002f63" />
      <path d="M11 18c14 0 16 14 31 14" stroke="#2ebad5" strokeWidth="5" strokeLinecap="round" />
      <path d="M11 46c14 0 16-14 31-14" stroke="#2ebad5" strokeWidth="5" strokeLinecap="round" />
      <path d="M11 32h31" stroke="#8fdcec" strokeWidth="5" strokeLinecap="round" />
      <circle cx="47" cy="32" r="7" fill="#ffffff" />
    </svg>
  );
}
