import type { SVGProps } from 'react';

const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

export const TablesIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
  </svg>
);

export const BarIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M5.5 3.5h13l-6.5 8-6.5-8Z" />
    <path d="M12 11.5v8M8 20.5h8" />
  </svg>
);

export const AlertsIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </svg>
);

export const ProfileIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="8.5" r="4" />
    <path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5" />
  </svg>
);

export const KitchenIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M7.5 10.5a4 4 0 0 1 1.2-7.8A4.5 4.5 0 0 1 12 1.5h0a4.5 4.5 0 0 1 3.3 1.2 4 4 0 0 1 1.2 7.8V16h-9Z" />
    <path d="M7.5 19.5h9" />
  </svg>
);

export const AdminIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} {...p}>
    <path d="M4.5 6.5h9M17.5 6.5h2M4.5 12h3M11.5 12h8M4.5 17.5h9M17.5 17.5h2" />
    <circle cx="15.5" cy="6.5" r="2" />
    <circle cx="9.5" cy="12" r="2" />
    <circle cx="15.5" cy="17.5" r="2" />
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

export function Logo({ size = 32 }: { size?: number }) {
  // The app icon from the brand book: shield with an empty plate, fork and knife, on forest green.
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#1e4d3b" />
      <g transform="translate(6.5 6) scale(.73)">
        <path
          d="M24 3.5 40 9.3v12.9c0 10-6.6 18-16 22.3C14.6 40.2 8 32.2 8 22.2V9.3Z"
          fill="#f5f0e6"
        />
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
      </g>
    </svg>
  );
}
