# 4. CODEBASE.md is the repo map, seeded at Stage 0, with one writer per mode

Date: 2026-11-29 · Status: accepted

## Decision
- `CODEBASE.md` at the repo root lists where things are and how to run them: commands, module → path, seams, test helpers and fixtures, and gotchas.
- Every entry is specific: an exact path, symbol or command plus the detail that matters. There is no line cap and no narrative.
- `/build-flow` Stage 0 seeds it from one scan of the repo.
- **One writer per mode:**
  - In a batch, the orchestrator at the curate step of each layer.
  - With `implement`, the main session at commit time.
- Sub-agents and reviewers suggest through `Codebase notes`, `Codebase gaps` and `Codebase corrections`.
- Agents navigate and run tests from `CODEBASE.md` instead of searching or guessing commands. Anything they had to search for is reported as a gap.
- It is separate from the vault's `Ideas/memory.md` (decisions, written by the hook-activity-monitor mod), `CONTEXT.md` (domain terms) and `docs/adr/` (decisions).

## Consequences
Fewer tokens spent exploring, and no write conflicts between parallel worktrees. Its quality depends on the curator removing stale entries.
