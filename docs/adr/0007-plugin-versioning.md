# 7. Version each plugin in plugin.json, with a changelog, tags and a CI check

Date: 2026-12-17 · Status: accepted

## Context
The marketplace entries and the `plugin.json` files disagreed (skibidi 0.2.0 vs 0.2.1, hook-activity-monitor 0.5.0 vs 0.6.1); `claude plugin validate` warns that `plugin.json` silently wins. Two changes to skibidi (8e727b8, accdc02) merged after 0.2.1 without a bump, so installed copies never received them: Claude Code updates a plugin only when its version changes. There were no tags and no changelog, and a run's `ORCHESTRATION.md` didn't say which plugin version or flow it used, so the retros couldn't compare the review loop with the council on the record.

## Decision
- `plugin.json` is the only place a version is set; the marketplace entries drop `version`.
- Every change under a plugin's folder bumps its version, with a `## <version>` entry in the plugin's `CHANGELOG.md`. Before 1.0, minor for new behaviour, patch for wording and fixes.
- Releases are tagged `<plugin>--v<version>` with `claude plugin tag --push` after the merge, which is the Claude Code convention. Past versions are tagged at the commits that set them.
- `scripts/check-versions.sh` enforces the bump, the changelog entry and the marketplace rule, and a GitHub Actions workflow runs it on each PR.
- `batch-implement` writes `Plugin:` and `Variant:` lines into `ORCHESTRATION.md` at B1.

## Consequences
Updates reach installed copies whenever a plugin changes, and any machine can pin a release by tag. Each PR that touches a plugin carries a bump and a changelog line, which is a small cost. The check compares with the PR's base, so two open PRs can pick the same next version; the second to merge rebases and bumps again. `Plugin:` reads the version from the installed copy, whose cache folder usually isn't a git checkout, so the commit is often `unknown`; the version is what counts.
