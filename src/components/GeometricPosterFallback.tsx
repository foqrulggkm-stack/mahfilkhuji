interface GeometricPosterFallbackProps {
  venue?: string;
  compact?: boolean;
}

export function GeometricPosterFallback({
  venue,
  compact = false,
}: GeometricPosterFallbackProps) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#0E3F2D] via-[#114B36] to-[#0A2E21] p-5 text-center select-none">
      {/* Subtle geometric lattice SVG pattern */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-15"
        viewBox="0 0 200 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id="islamic-star-lattice"
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M20 0 L25 15 L40 20 L25 25 L20 40 L15 25 L0 20 L15 15 Z"
              fill="none"
              stroke="#D4AF37"
              strokeWidth="0.7"
            />
            <circle cx="20" cy="20" r="3" fill="none" stroke="#D4AF37" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="200" height="200" fill="url(#islamic-star-lattice)" />
      </svg>

      {/* Architectural arch & lantern emblem */}
      <div className="relative z-10 flex flex-col items-center">
        <svg
          className={compact ? 'h-16 w-16 text-[#DFBE6F]' : 'h-24 w-24 text-[#DFBE6F]'}
          viewBox="0 0 80 80"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M16 70 V38 C16 24 27 14 40 8 C53 14 64 24 64 38 V70"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M22 70 V40 C22 29 30 21 40 16 C50 21 58 29 58 40 V70"
            stroke="currentColor"
            strokeWidth="0.9"
            strokeOpacity="0.65"
          />
          <line x1="40" y1="16" x2="40" y2="28" stroke="currentColor" strokeWidth="1.2" />
          <path
            d="M34 32 L40 27 L46 32 L45 46 L40 51 L35 46 Z"
            stroke="currentColor"
            strokeWidth="1.3"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <circle cx="40" cy="39" r="2.2" fill="#FDE68A" />
          <line x1="12" y1="70" x2="68" y2="70" stroke="currentColor" strokeWidth="1.2" />
        </svg>

        {venue && (
          <p
            className={`mt-2.5 line-clamp-2 max-w-[220px] font-serif text-[#F5EFE0] ${
              compact ? 'text-xs leading-relaxed' : 'text-sm leading-relaxed'
            }`}
          >
            {venue}
          </p>
        )}
      </div>
    </div>
  );
}
