# 6. Codex writes the tests first, reviews adversarially, and a council settles fixes

Date: 2026-12-09 · Status: accepted · Amends: 0003

## Context
Thomas has a ChatGPT subscription that sits mostly idle during the week, while Claude usage runs near its limit. He works mainly in Claude Code cloud sessions, where the `codex` plugin for Claude Code (openai/codex-plugin-cc) can't be loaded or logged in. Codex cloud can be reached through GitHub, on the subscription, with `@codex` comments on a PR.

## Decision
- **Tests first by Codex.** For a `/build-flow run` feature, `ORCHESTRATION.md` defaults to `Tests by: codex`. The new `codex-tests` skill opens a PR with a self-contained brief, and Codex builds the contract tickets and writes every ticket's failing tests in it. Each ticket's context pack gains a **Tests** field, separate from **Owns**.
- **Claude checks Codex's tests** before building on them: a `code-reviewer` on the new `Tests` axis checks that each test traces to the spec, fails for the right reason, and stays inside the brief's files. Disputes go back to Codex as a `@codex` comment (2 rounds at most), then to Thomas. Claude never edits Codex's tests, and implementers make them pass without changing them.
- **Three reviewers per layer.** The Claude Standards and Spec reviewers stay, and Codex adds an adversarial review on the batch PR (`@codex review …`), with its stance set in the repo's `AGENTS.md` `## Code Review Rules`, adapted from the plugin's adversarial prompt.
- **A council decides.** A read-only `review-council` agent (Opus) checks every finding against the code at `HEAD`, merges duplicates, settles conflicts (spec, then a `rule`, then the standard), and gives each a verdict: fix, leave, reject or ask. Spec fixes and fixes two reviewers agree on are made automatically; single-reviewer fixes, leaves and asks still pause for Thomas. The Opus orchestrator can overrule the council with a logged reason.

## Consequences
Two model families check each other: Codex sets the target and attacks the result, Claude reviews the target and builds to it. A run now depends on GitHub and Codex cloud, adds wait time per layer, and costs a manual step if Codex doesn't push to the tests branch (not yet proven). `implement` mode keeps the two Claude reviewers only. If the repo isn't connected to Codex, `Tests by: claude` and `Codex review: off` restore the old flow.
