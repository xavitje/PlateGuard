import type { SVGProps } from 'react';

const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

export const TablesIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
  </svg>
);

export const BarIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M8 22h8M12 11v11M19 3l-7 8-7-8Z" />
  </svg>
);

export const AlertsIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
  </svg>
);

export const ProfileIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);

export const KitchenIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1ZM6 17h12" />
  </svg>
);

export const AdminIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4" />
  </svg>
);

export const ChevronLeft = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />
  </svg>
);

export const Plus = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const Upload = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />
    <path d="M4.5 15v3.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15" />
  </svg>
);

/** The bare shield with an empty plate, fork and knife, for on a green surface. */
export function Shield({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 44) / 36} viewBox="6 2 36 44" aria-hidden="true">
      <ShieldShape />
    </svg>
  );
}

const ShieldShape = () => (
  <>
    <path d="M24 3.5 40 9.3v12.9c0 10-6.6 18-16 22.3C14.6 40.2 8 32.2 8 22.2V9.3Z" fill="#f5f0e6" />
    <circle cx="24" cy="22" r="6.8" fill="#1e4d3b" />
    <path
      d="M12.6 13.6v5.4M14.6 13.6v16.6M16.6 13.6v5.4M12.6 19c0 1.6 .9 2.4 2 2.4s2-.8 2-2.4"
      fill="none"
      stroke="#1e4d3b"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M32.2 13.4c2 .9 2.9 3.6 2.9 7.6v1.2h-2.9Z" fill="#1e4d3b" />
    <rect x="32.2" y="21.4" width="1.7" height="8.8" rx=".85" fill="#1e4d3b" />
  </>
);

/** The app icon from the brand book: the shield on forest green. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#1e4d3b" />
      <g transform="translate(6.5 6) scale(.73)">
        <ShieldShape />
      </g>
    </svg>
  );
}
