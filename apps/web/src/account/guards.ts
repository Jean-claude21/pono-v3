import { redirect } from '@tanstack/react-router';
import type { MeResponse } from '@pono/contracts';

/** The console needs a signed-in person who accepted the current terms. */
export function requireMember(viewer: MeResponse | null, next?: string): MeResponse {
  if (!viewer) {
    throw next
      ? redirect({ href: `/sign-in?next=${encodeURIComponent(next)}` })
      : redirect({ to: '/sign-in' });
  }
  if (!viewer.termsAccepted)
    throw redirect({ href: next ? `/welcome?next=${encodeURIComponent(next)}` : '/welcome' });
  return viewer;
}

export function requireAdmin(viewer: MeResponse | null): MeResponse {
  const member = requireMember(viewer);
  if (member.role !== 'admin') throw redirect({ to: '/' });
  return member;
}
