# 8. A hook makes agents read the docs, and reviewers the spec ticket, first

Date: 2026-12-22 · Status: accepted · Amends: 0004, 0005

(0007 is taken by plugin versioning, on its own branch.)

## Context
The agent definitions asked sub-agents to use `CODEBASE.md` and reviewers to respect the spec, in prose. In the d2d-demo run (retro, 2026-12-17) Standards fixes overrode two spec decisions and cost a full review round, and a "read-only" agent ignored a prose limit on Bash. A rule that matters needs a mechanical check.

## Decision
- `hooks/read_first.py` denies a gated agent's tool calls until it has Read `CONTEXT.md` and `CODEBASE.md` in full. Only files that exist are required.
- **Gated:** the plugin's own agents always; every other sub-agent once `build-flow`, `batch-implement`, `codex-tests`, `wayfinder` or `grill-with-docs` has started in the session; the main session too for `wayfinder` and `grill-with-docs`, whose work happens there.
- **`code-reviewer` also fetches the spec ticket**, on every axis (the hook sees the agent type, not the axis). Its prompt must carry a `Spec:` line, or the start is denied. `Spec: none` is the explicit way out.
- On the Standards axis, a spec decision wins over a standard.
- Prompts name `CODEBASE.md` sections instead of pasting them.

## Considered options
- **Inject the files at SubagentStart:** hook context is capped at 10,000 characters, and Lab Hub's `CODEBASE.md` alone is 26 KB.
- **Hooks in the agents' frontmatter:** ignored for agents that come from a plugin.

## Consequences
Every sub-agent pays for both files in full (about 8k tokens in Lab Hub), so pruning `CODEBASE.md` matters more. The gate fails open: a hook error, a missing `python3`, 5 denials for an agent from outside the plugin, or 3 failed ticket fetches let the work go on. It proves a file was read, not that it was followed.
