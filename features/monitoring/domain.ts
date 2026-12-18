/** Pono's monitoring (spec 013): pure rules. */

/**
 * An error message as it can be kept: no token, no pass, no secret-looking string, no address
 * parameters, at most 300 characters.
 */
export function sanitize(message: string): string {
  return message
    .replace(/(pono-(?:pass|at|rt|code)-)[A-Za-z0-9_-]+/g, '$1[hidden]')
    .replace(/\b(?:sk-[a-z]+-|ghs_|ghp_|gho_|github_pat_|npg_)[A-Za-z0-9_-]+/g, '[hidden]')
    .replace(/(https?:\/\/[^\s?#]+)\?[^\s#]*/g, '$1?[hidden]')
    .replace(/\/\/[^/\s:@]+:[^@\s/]+@/g, '//[hidden]@')
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[hidden]')
    .slice(0, 300);
}

/** Errors of the same kind and code are one line. */
export const incidentKey = (kind: string, code: string) => `${kind}:${code}`.slice(0, 120);

/** The first instant of the UTC month. */
export const monthStart = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
