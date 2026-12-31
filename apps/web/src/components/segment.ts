/** One look for every "pick one of a few" control and filter: pills, the chosen one solid green. */
export const segmentTrack = 'flex flex-wrap gap-2';

export const segmentItem = (active: boolean) =>
  `press inline-flex min-h-11 shrink-0 items-center justify-center rounded-[10px] px-4 text-base font-semibold whitespace-nowrap no-underline transition-colors duration-150 ${
    active
      ? 'bg-green text-on-green'
      : 'bg-card text-ink shadow-[inset_0_0_0_1.5px_var(--pg-line-strong)] hover:bg-hover'
  }`;
