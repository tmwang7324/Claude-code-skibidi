# 5. Implementer and code-reviewer agent definitions

Date: 2026-11-29 · Status: accepted

## Decision
- **`implementer`** runs on Sonnet with Read, Grep, Glob, Write, Edit, Bash and Skill.
  - It builds one ticket test-first in its worktree, through `implement`/`tdd` with no seam confirmation and no code review.
  - It changes only the files it owns.
  - After **3 failed attempts** on the same failure it stops and reports.
  - It returns a fixed short report.
- **`code-reviewer`** runs on Sonnet with Read, Glob, Grep, Bash and Skill.
  - It covers one axis per instance and is read-only: Bash only for `git diff/log/show` and the listed test command.
  - It skips anything a promoted `rule` allows.
  - It describes personal text and secrets instead of quoting them.
- Both navigate with `CODEBASE.md` first.

## Consequences
Bash is needed because tests must run and diffs must be visible. The reviewer's read-only rule is an instruction, not a hard tool limit.
