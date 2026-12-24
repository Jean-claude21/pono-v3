# @pono/library

The skills an agent follows (spec 038e): Pono's (`packages/skills`), the person's own, and which ones
are on in each project.

- **What is on**: the safety skills always; then the person's word; then what the project's method
  proposes. Only the person's word is stored (`project_skills`).
- **Adding**: `readSkill` reads a folder, a zip, a repository, the public directory or a text, and
  keeps nothing. `keepSkill` keeps what the person has read.
- **Limits**: 60 files, 600 KB of text; PNG, JPEG or WebP pictures of 1 MB, 4 MB in all, told by their
  bytes and kept in base64 (`encoding`). What is neither is left out and named; a change with one is refused.
- **Lists** never read the files: `skillContent` does.
- **The agent** gets the files of the skills that are on (`projectSkillSet`), its own copy, in the sandbox.
- Ports: `SkillSource` (a public repository), `SkillDirectory` (a public search).
