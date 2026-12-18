export function Logo({ size = 32, text = true }: { size?: number; text?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a98dfe" /><stop offset="1" stopColor="#c1aaff" /></linearGradient></defs>
        <rect width="32" height="32" rx="8" fill="url(#lg)" />
        <path d="M7 21l6-7 4 4 8-9" stroke="#0b0714" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {text && <span className="font-display text-lg font-medium tracking-tight text-white">InsightFlow <span className="gradient-text">AI</span></span>}
    </span>
  );
}
