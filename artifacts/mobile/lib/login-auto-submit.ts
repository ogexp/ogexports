export const AUTO_SIGN_IN_DELAY_MS = 1000;
export const AUTO_SIGN_IN_IDLE_MS = 2000;

export function isAutoSignInEligible(email: string, password: string, apiOrigin: string): boolean {
  const normalizedEmail = email.trim();
  return !!apiOrigin
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    && password.length > 0;
}

export function getLoginAttemptKey(email: string, password: string): string {
  return `${email.trim().toLowerCase()}\u0000${password}`;
}
