/** A public repository, read as a zip archive. Errors carry `code` `skill_source_missing`. */
export interface SkillSource {
  /** The site whose addresses it reads, as a domain. */
  host: string;
  /** `owner/name`, a reference (branch, tag) or the default one. */
  archive(repository: string, ref: string | null): Promise<Uint8Array>;
}

/** A public directory of skills, asked on the person's search only. */
export interface SkillDirectory {
  search(words: string): Promise<{ repository: string; skill: string; installs: number }[]>;
}
