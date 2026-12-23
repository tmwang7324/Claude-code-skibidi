# 9. An unattended build mode where reviewers confirm the fixes

Date: 2026-12-22 · Status: accepted · Amends: 0003, 0006

## Context
The d2d-demo build (Dec 15–17) ran without Codex, the council or pauses, by overriding `build-flow` in the prompt. Its reviewers confirmed the fixes until clean, in 2, 3 and 2 rounds. The retro found the confirmation cheap and useful: it caught two fixes that broke spec decisions. What it lacked was the council's check of each fix against the spec before fixing.

## Decision
- `/build-flow loop <feature>` is that run as a command. It sets `Review: loop` and `Pauses: off`, and `batch-implement` follows `REVIEW-LOOP.md` instead of Stage B3.
- Every proposed fix is checked against the spec's decisions before any fixing starts.
- At most 3 rounds per layer. An open must-fix after that stops the run.
- **Planning stays with the user.** The d2d-demo agent answered its own grill questions, and nobody checked them.
- `run` keeps the council and stays the choice for shared-contract work or when a second model's view matters.

## Consequences
No waiting on the Mac or the Codex watcher. The orchestrator makes calls the user would otherwise make, so each one is logged and the hand-back leads with the ones the user should check. One model reviews its own family's code: a blind spot the council's Codex reviewer would cover.
