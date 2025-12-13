export default function EclipseLogo({ className = '' }) {
  // Renders: E + (custom eclipse C) + LIPSE
  // The custom "C" is formed by a glowing sun disk partially occluded by a black disk.
  return (
    <span
      className={`inline-flex items-center ${className}`}
      aria-label="ECLIPSE"
      role="img"
    >
      <span className="font-black tracking-[0.22em] text-white/90 select-none">E</span>
      <span className="mx-[0.12em] inline-flex items-center translate-y-[0.02em]">
        <svg
          width="1em"
          height="1em"
          viewBox="0 0 100 100"
          aria-hidden="true"
          focusable="false"
          style={{ overflow: 'visible' }}
        >
          <defs>
            <radialGradient id="eclipseSun" cx="35%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#fffbe6" />
              <stop offset="45%" stopColor="#ffe08a" />
              <stop offset="78%" stopColor="#ffb703" />
              <stop offset="100%" stopColor="#ff6a00" />
            </radialGradient>
            <filter id="sunGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="blur" />
              <feColorMatrix
                in="blur"
                type="matrix"
                values="
                  1.15 0    0    0 0
                  0    1.00 0    0 0
                  0    0    0.30 0 0
                  0    0    0    1 0"
                result="warm"
              />
              <feMerge>
                <feMergeNode in="warm" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Back (sun) disk */}
          <circle cx="46" cy="50" r="36" fill="url(#eclipseSun)" filter="url(#sunGlow)" />
          {/* Front (moon) disk */}
          <circle cx="60" cy="50" r="36" fill="#000000" />
        </svg>
      </span>
      <span className="font-black tracking-[0.22em] text-white/90 select-none">LIPSE</span>
    </span>
  );
}


