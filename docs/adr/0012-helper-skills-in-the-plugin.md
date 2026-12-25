# 12. The plugin carries every skill a build calls

Date: 2026-12-25 · Status: accepted

## Context
`build-flow` called ten skills that lived only in `~/.claude/skills`, so a cloud session with the plugin installed could not run a build. A bare `code-review` there could also start Claude Code's own skill of that name.

## Decision
- Move them from `Skills/` into the plugin, including `codebase-design`, which `tdd` calls. One copy, not two.
- Call them by their full `skibidi:` names.
- They are Matt Pocock's (MIT). Each folder carries his license and each `SKILL.md` names him and says what was changed here.
- Keep this repo's versions rather than his latest: the flow relies on the changed `grilling` and `code-review`.

## Consequences
Updates from his repo are merged by hand. Old copies in `~/.claude/skills` show up twice until they are removed.
