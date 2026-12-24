import type { MemberRole, SharedProjectResponse, SharedSpec } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

export const ROLES: readonly MemberRole[] = ['reader', 'contributor'];
type SharedRole = SharedProjectResponse['project']['role'];
export const ROLE_LABEL: Record<SharedRole, () => string> = {
  reader: m.role_reader,
  contributor: m.role_contributor,
  operator: m.role_operator,
};
/** The same role, said to the member. */
export const YOUR_ROLE: Record<SharedRole, () => string> = {
  reader: m.role_reader_yours,
  contributor: m.role_contributor_yours,
  operator: m.role_operator_yours,
};
/** What a role allows, said to the owner. */
export const ROLE_NOTE: Record<MemberRole, () => string> = {
  reader: m.role_reader_note,
  contributor: m.role_contributor_note,
};

const PROBLEM: Record<string, () => string> = {
  too_many_invites: m.people_error_invites,
  too_many_members: m.people_error_members,
  invite_own: m.invite_own,
  member_reads_only: m.shared_error_reader,
  too_many_proposals: m.shared_error_proposals,
  invalid_help: m.help_error_invalid,
  help_open: m.help_error_open,
  too_many_help: m.help_error_many,
  invalid_spec: m.specs_error_invalid,
  not_found: m.people_error_gone,
};
export const memberProblem = (code: string) => (PROBLEM[code] ?? m.error_network)();

/** What a member reads under a spec: who waits for whom, and who proposed it. */
export function sharedNote(
  spec: Pick<SharedSpec, 'waitsForOwner' | 'proposer'>,
  owner: string,
): string | null {
  return (
    [
      spec.waitsForOwner ? m.shared_waits_owner({ owner }) : null,
      spec.proposer ? m.shared_proposed_by({ login: spec.proposer }) : null,
    ]
      .filter(Boolean)
      .join(' · ') || null
  );
}
