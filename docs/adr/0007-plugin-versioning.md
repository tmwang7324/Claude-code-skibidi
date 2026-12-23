# 7. Version each plugin in plugin.json, with a changelog, tags and a CI check

Date: 2026-12-17, updated 2026-12-23 · Status: accepted

## Context
The marketplace entries and the `plugin.json` files disagreed (skibidi 0.2.0 vs 0.2.1, hook-activity-monitor 0.5.0 vs 0.6.1); `claude plugin validate` warns that `plugin.json` silently wins. Changes to skibidi merged without a bump twice (8e727b8 and accdc02 after 0.2.1, then 57309a4 and 2636e4c after 0.4.0), so copies installed at those versions did not receive them: Claude Code updates a plugin only when its version changes. There were no tags and no changelog, and a run's `ORCHESTRATION.md` didn't say which plugin version it used, so retros couldn't tie a result to a version.

## Decision
- `plugin.json` is the only place a version is set; the marketplace entries drop `version`.
- Every change under a plugin's folder bumps its version, with a `## <version>` entry in the plugin's `CHANGELOG.md`. Before 1.0, minor for new behaviour, patch for wording and fixes.
- Releases are tagged `<plugin>--v<version>` with `claude plugin tag --push` after the merge, which is the Claude Code convention. Past versions are tagged at the commits that set them.
- `scripts/check-versions.sh` enforces the bump, the changelog entry and the marketplace rule, and a GitHub Actions workflow runs it on each PR and each push to `main`. On a push it can only report the problem, not block it.
- `batch-implement` writes a `Plugin:` line into `ORCHESTRATION.md` at B1. The review mode is already in its `Review:`, `Pauses:` and `Codex review:` lines (ADR 0009).

## Consequences
Updates reach installed copies whenever a plugin changes, and any machine can pin a release by tag. Each PR that touches a plugin carries a bump and a changelog line, which is a small cost. The check compares with the PR's base, so two open PRs can pick the same next version; the second to merge rebases and bumps again. `Plugin:` reads the version from the installed copy, whose cache folder usually isn't a git checkout, so the commit is often `unknown`; the version is what counts.
