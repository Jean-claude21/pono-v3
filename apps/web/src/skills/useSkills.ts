import { useCallback, useEffect, useState } from 'react';
import type { SkillsResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';

/** Pono's skills and the person's; `failed` when they cannot be read. */
export function useSkills() {
  const [skills, setSkills] = useState<SkillsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch('/v1/skills', { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setSkills((await response.json()) as SkillsResponse);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { skills, failed, load };
}

/** What the API answers, or the code of the problem. */
export async function ask<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<{ data: T; code: null } | { data: null; code: string }> {
  const response = await (
    method === 'GET' ? fetch(path, { credentials: 'same-origin' }) : sendJson(method, path, body)
  ).catch(() => null);
  const said = (await response?.json().catch(() => null)) as unknown;
  if (response?.ok) return { data: said as T, code: null };
  return {
    data: null,
    code: (said as { error?: { code?: string } } | null)?.error?.code ?? 'failed',
  };
}

export const FAMILY_LABEL = {
  design: m.skill_family_design,
  safety: m.skill_family_safety,
  features: m.skill_family_features,
  ways: m.skill_family_ways,
} as const;

/** Error codes the API answers with, in the person's words. */
const PROBLEM: Record<string, () => string> = {
  skill_no_file: m.skill_error_no_file,
  skill_no_description: m.skill_error_no_description,
  skill_too_large: m.skill_error_too_large,
  skill_path: m.skill_error_path,
  skill_twice: m.skill_error_twice,
  skill_image: m.skill_error_image,
  skill_address: m.skill_error_address,
  skill_source_missing: m.skill_error_source,
  skill_not_zip: m.skill_error_zip,
  skill_name_pono: m.skill_error_name_pono,
  skill_name_taken: m.skill_error_name_taken,
  skills_full: m.skill_error_full,
  skill_directory: m.skill_error_directory,
};
export const skillProblem = (code: string): string => (PROBLEM[code] ?? m.skill_error_failed)();
