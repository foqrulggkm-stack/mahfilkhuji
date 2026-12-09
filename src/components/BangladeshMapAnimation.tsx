import React from 'react';

interface BangladeshMapAnimationProps {
  className?: string;
}

const DIVISION_NODES = [
  { name: 'ঢাকা', cx: 121, cy: 149, delay: '0s', primary: true },
  { name: 'চট্টগ্রাম', cx: 183, cy: 219, delay: '0.6s', primary: false },
  { name: 'সিলেট', cx: 185, cy: 97, delay: '1.2s', primary: false },
  { name: 'রাজশাহী', cx: 42, cy: 122, delay: '1.8s', primary: false },
  { name: 'রংপুর', cx: 70, cy: 57, delay: '2.4s', primary: false },
  { name: 'খুলনা', cx: 83, cy: 195, delay: '0.9s', primary: false },
  { name: 'বরিশাল', cx: 118, cy: 202, delay: '1.5s', primary: false },
  { name: 'ময়মনসিংহ', cx: 121, cy: 104, delay: '2.1s', primary: false },
];

const BANGLADESH_PATH =
  'M 31 14 L 50 31 L 60 26 L 92 37 L 94 79 L 110 82 L 155 85 L 191 84 L 213 98 L 199 119 L 171 133 L 156 152 L 166 181 L 203 166 L 209 202 L 219 243 L 214 269 L 203 295 L 189 263 L 181 221 L 169 212 L 151 222 L 136 240 L 110 244 L 101 241 L 84 249 L 62 253 L 54 186 L 41 152 L 42 123 L 17 108 L 57 80 L 36 64 L 20 42 Z';

export const BangladeshMapAnimation: React.FC<BangladeshMapAnimationProps> = ({
  className = '',
}) => {
  return (
    <div
      aria-hidden="true"
      className={`relative flex items-center justify-center select-none ${className}`}
    >
      {/* Subtle warm radial ambient glow behind the map */}
      <div className="bd-map-glow pointer-events-none absolute inset-2 rounded-full bg-[#FDE68A]/15 blur-xl" />

      <svg
        viewBox="0 0 240 310"
        className="bd-map-float relative h-full w-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.28)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="bdMapFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1B6B4D" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#14533B" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#0C3828" stopOpacity="0.98" />
          </linearGradient>
          <linearGradient id="bdMapBorder" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#FDE68A" />
          </linearGradient>
        </defs>

        {/* Base Country Silhouette */}
        <path
          d={BANGLADESH_PATH}
          fill="url(#bdMapFill)"
          stroke="rgba(253, 230, 138, 0.35)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Animated Luminous Border Sweep */}
        <path
          d={BANGLADESH_PATH}
          fill="none"
          stroke="url(#bdMapBorder)"
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="bd-map-trace"
        />

        {/* Subtle Major River Curves (Jamuna - Padma - Meghna) */}
        <path
          d="M 92 48 Q 96 95 104 142 Q 124 166 138 228"
          stroke="rgba(253, 230, 138, 0.18)"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 46 126 Q 85 138 112 152"
          stroke="rgba(253, 230, 138, 0.16)"
          strokeWidth="1.4"
          strokeLinecap="round"
          fill="none"
        />

        {/* Connecting Network Lines from Dhaka Center */}
        {DIVISION_NODES.filter((n) => !n.primary).map((node) => (
          <line
            key={`line-${node.name}`}
            x1={121}
            y1={149}
            x2={node.cx}
            y2={node.cy}
            stroke="rgba(253, 230, 138, 0.2)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
        ))}

        {/* Animated Active Division Beacons */}
        {DIVISION_NODES.map((node) => (
          <g key={node.name} transform={`translate(${node.cx}, ${node.cy})`}>
            <circle
              r={node.primary ? 15 : 11}
              fill="none"
              stroke="#FDE68A"
              strokeWidth="1.6"
              className="bd-map-ripple"
              style={{ animationDelay: node.delay }}
            />
            <circle
              r={node.primary ? 15 : 11}
              fill="none"
              stroke="#FCD34D"
              strokeWidth="1.2"
              className="bd-map-ripple"
              style={{ animationDelay: `calc(${node.delay} + 1.1s)` }}
            />
            <circle
              r={node.primary ? 4.2 : 3}
              fill="#FDE68A"
              className="bd-map-node"
              style={{ animationDelay: node.delay }}
            />
          </g>
        ))}
      </svg>
    </div>
  );
};
