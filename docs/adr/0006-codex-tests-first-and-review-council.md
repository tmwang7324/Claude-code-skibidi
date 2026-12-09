# 6. Codex writes the tests first, reviews adversarially, and a council settles fixes

Date: 2026-12-09 · Status: accepted · Amends: 0003

## Context
Thomas has a ChatGPT subscription that sits mostly idle during the week, while Claude usage runs near its limit. He works mainly in Claude Code cloud sessions, where the `codex` plugin for Claude Code (openai/codex-plugin-cc) can't be loaded or logged in. The `@codex` GitHub integration was tried as the way in, but it runs an older model than the ones Thomas wants, and its model can't be chosen from the comment.

## Decision
- **Codex runs locally, driven by PR labels.** `scripts/codex-watch.sh` runs on Thomas's computer, polls the repo for PRs labeled `codex:tests` or `codex:review`, runs `codex exec` with `gpt-6.1-sol` (tests) or `gpt-6.1-terra` (review), pushes or comments the result, and relabels `codex:done` or `codex:failed`. The cloud orchestrator only opens PRs and sets labels.
- **Tests first by Codex.** For a `/build-flow run` feature, `ORCHESTRATION.md` defaults to `Tests by: codex`. The new `codex-tests` skill opens a PR with a self-contained brief, and Codex builds the contract tickets and writes every ticket's failing tests in it. Each ticket's context pack gains a **Tests** field, separate from **Owns**.
- **Claude checks Codex's tests** before building on them: a `code-reviewer` on the new `Tests` axis checks that each test traces to the spec, fails for the right reason, and stays inside the brief's files. Disputes go back to Codex as a new round in the brief plus the label (2 rounds at most), then to Thomas. Claude never edits Codex's tests, and implementers make them pass without changing them.
- **Three reviewers per layer.** The Claude Standards and Spec reviewers stay, and Codex adds an adversarial review on the batch PR (label `codex:review`, focus in a `/codex-review` comment), with its stance set in the repo's `AGENTS.md` `## Code Review Rules`, adapted from the plugin's adversarial prompt.
- **A council decides.** A read-only `review-council` agent (Opus) checks every finding against the code at `HEAD`, merges duplicates, settles conflicts (spec, then a `rule`, then the standard), and gives each a verdict: fix, leave, reject or ask. Spec fixes and fixes two reviewers agree on are made automatically; single-reviewer fixes, leaves and asks still pause for Thomas. The Opus orchestrator can overrule the council with a logged reason.

## Consequences
Two model families check each other: Codex sets the target and attacks the result, Claude reviews the target and builds to it. A run now needs Thomas's computer on with the watcher running, and adds wait time per layer. The script has not been run end to end against a real PR. `implement` mode keeps the two Claude reviewers only. If the watcher isn't running, `Tests by: claude` and `Codex review: off` restore the old flow.
