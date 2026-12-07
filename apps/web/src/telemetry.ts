import { usageArea, type ClientError } from '@plateguard/contracts';

/**
 * Site use and browser errors for the platform dashboard. Sends the area of the app only
 * (kitchen, tables...), never the address, who is signed in, or any id. No cookie or storage:
 * a visit is simply the first page of a page load.
 */
let lastArea: string | null = null;
let reported = 0;
/** Errors sent per page load; a loop of the same crash stops here. */
const MAX_REPORTS = 10;

function send(path: string, body: unknown) {
  if (import.meta.env.MODE === 'test') return;
  const data = JSON.stringify(body);
  const blob = new Blob([data], { type: 'application/json' });
  // sendBeacon survives leaving the page; fetch where it is missing (old browsers, tests).
  if (navigator.sendBeacon?.(`/api/telemetry/${path}`, blob)) return;
  void fetch(`/api/telemetry/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: data,
    keepalive: true,
  }).catch(() => undefined);
}

/** A page seen; counted once per area change, not per click inside a page. */
export function trackView(pathname: string) {
  const area = usageArea(pathname);
  if (area === lastArea) return;
  send('view', { area, visit: lastArea === null });
  lastArea = area;
}

/** An error in the browser, sent once per kind and at most MAX_REPORTS per page load. */
export function reportError(error: unknown) {
  if (reported >= MAX_REPORTS) return;
  reported++;
  const err = error instanceof Error ? error : new Error(String(error));
  const body: ClientError = {
    area: usageArea(location.pathname),
    message: `${err.name}: ${err.message}`,
    detail: err.stack,
  };
  send('error', body);
}

/** Listens for page changes and for errors nothing else caught. */
export function startTelemetry(router: {
  state: { location: { pathname: string } };
  subscribe: (fn: (s: { location: { pathname: string } }) => void) => unknown;
}) {
  trackView(router.state.location.pathname);
  router.subscribe((s) => trackView(s.location.pathname));
  window.addEventListener('error', (e) => {
    // Only errors from our own scripts: browser extensions throw on every page.
    if (e.filename && !e.filename.startsWith(location.origin)) return;
    reportError(e.error ?? e.message);
  });
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
}
