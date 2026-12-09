/** Only same-origin app paths may be used after authentication. */
export function safeNrcsNext(value: string | null | undefined) {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/dashboard';
  const path = value.split(/[?#]/)[0];
  if (path === '/login' || path.startsWith('/auth/') || path.startsWith('/api/auth/')) return '/dashboard';
  return value;
}

export function needsNrcsMfa(user: { factors?: { status?: string }[] }, level: string | null | undefined) {
  return !!user.factors?.some(factor => factor.status === 'verified') && level !== 'aal2';
}
