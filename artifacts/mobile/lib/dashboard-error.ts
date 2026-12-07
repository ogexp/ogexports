export type DashboardErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'server'
  | 'network'
  | 'unknown';

export type DashboardErrorDetails = {
  kind: DashboardErrorKind;
  message: string;
  action: 'reauthenticate' | 'support' | 'retry';
  actionLabel: string;
};

export function describeDashboardError(error: unknown): DashboardErrorDetails {
  const source = error && typeof error === 'object'
    ? error as Record<string, unknown>
    : {};
  const status = typeof source.status === 'number'
    ? source.status
    : Number(source.status);
  const details = [source.message, source.name, source.code]
    .filter(value => typeof value === 'string')
    .join(' ')
    .toLowerCase();

  if (status === 401) {
    return {
      kind: 'unauthorized',
      message: 'Your saved sign-in could not be verified. Sign in again to reload your account.',
      action: 'reauthenticate',
      actionLabel: 'Sign in again',
    };
  }

  if (status === 403) {
    return {
      kind: 'forbidden',
      message: 'This account cannot access investor data. Contact OG Exports support.',
      action: 'support',
      actionLabel: 'Contact support',
    };
  }

  if (status === 404) {
    return {
      kind: 'not-found',
      message: 'The investor dashboard service is unavailable. Try again or contact support.',
      action: 'retry',
      actionLabel: 'Try again',
    };
  }

  if (Number.isFinite(status) && status >= 500) {
    return {
      kind: 'server',
      message: 'OG Exports is temporarily unable to load your portfolio. Try again shortly.',
      action: 'retry',
      actionLabel: 'Try again',
    };
  }

  if (/network request failed|failed to fetch|networkerror|network error|offline|internet connection|connection (?:refused|lost|unavailable)|econn(?:refused|reset|aborted)|err_network|timed? ?out/.test(details)) {
    return {
      kind: 'network',
      message: 'Could not reach OG Exports. Check your connection and try again.',
      action: 'retry',
      actionLabel: 'Try again',
    };
  }

  return {
    kind: 'unknown',
    message: 'Portfolio data is unavailable right now. Try again.',
    action: 'retry',
    actionLabel: 'Try again',
  };
}
