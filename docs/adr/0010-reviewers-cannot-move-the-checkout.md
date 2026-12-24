# 10. A hook stops reviewers from moving the checkout

Date: 2026-12-24 · Status: accepted · Extends: 0008

## Context
In the d2d-demo run a checkout detached HEAD while the reviewers were confirming fixes. The orchestrator shares that checkout, so its next two commits landed on no branch, and it reported them as pushed. The reviewer's definition already limited Bash in prose, which stops nothing.

## Decision
- The read-first hook denies `code-reviewer` and `review-council` any git command that moves HEAD or changes the checkout (`checkout`, `switch`, `reset`, `stash`, `merge` and the like, and `gh pr checkout`). `git diff` and `git show` read any commit without it.
- The orchestrator checks its branch after every report and push, in both review modes ("Git checks" in `batch-implement`).
- **Not worktrees for reviewers.** Each would have to be moved to the new commit every round, or the reviewer would test old code.

## Consequences
The hook matches command text, so a script that runs git gets past it. The Git checks catch what slips through.
