export const AUTO_SIGN_IN_IDLE_MS = 1100;

export function isAutoSignInEligible(email: string, password: string, apiOrigin: string): boolean {
  const normalizedEmail = email.trim();
  return !!apiOrigin
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    && password.length > 0;
}

export function getLoginAttemptKey(email: string, password: string): string {
  return `${email.trim().toLowerCase()}\u0000${password}`;
}
