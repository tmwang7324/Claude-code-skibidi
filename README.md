# claude-code-skibidi

Personal Claude Code plugins, published as the `tmwang-tools` marketplace.

| Plugin | What it adds |
|---|---|
| `skibidi` | `/skibidi:build-flow` (idea → grill → spec → tickets → build → explain; `run` builds with a council and pauses, `loop` builds unattended: review → fix → re-check until clean; both end with a retro on the workflow), `/skibidi:batch-implement` (orchestrated Sonnet sub-agents, layer by layer; per layer Claude Standards + Spec reviews and a Codex adversarial review, settled by a council), `/skibidi:codex-tests` (Codex writes the contract and failing tests first), `/skibidi:setup-thomas` (sets up a repo's CI, issue tracker, `CODEBASE.md`, `CONTEXT.md` and standards, keeping what exists and sorting `CLAUDE.md` into them; adapted from Matt Pocock's setup skill, MIT), `/skibidi:explain-code` (one interactive HTML page that teaches a change or a file; adapted from Geoffrey Litt's `explain-diff`) and `/skibidi:wayfinder` (maps an effort too big for one session as decision tickets on the issue tracker; Matt Pocock's skill, MIT), plus the `implementer`, `code-reviewer` and `review-council` agents, and a **read-first hook** (needs `python3`): build-flow sub-agents, and `wayfinder` and `grill-with-docs` sessions, must read `CONTEXT.md` and `CODEBASE.md` before any other tool call, reviewers must also fetch the spec ticket, and reviewers can't run git commands that move the checkout |
| `hook-activity-monitor` | Hook counters, deletion previews, and project memory saved to the vault |

## Install on a new machine

In Claude Code:

```
/plugin marketplace add tmwang7324/claude-code-skibidi
/plugin install skibidi@tmwang-tools
/plugin install hook-activity-monitor@tmwang-tools
```

To pull later changes: `/plugin marketplace update tmwang-tools`.

**Credits:** these skills in the plugin are by [Matt Pocock](https://github.com/mattpocock/skills), MIT license, and each folder carries his license: `grilling`, `domain-modeling`, `to-spec`, `to-tickets`, `implement`, `tdd`, `code-review`, `codebase-design`, `prototype`, `research` and `wayfinder`. `setup-thomas` and the retro stage are adapted from his. In all of them, calls to other skills use this plugin's names. `grilling` (one question at a time), `code-review` (test trace, `CODEBASE.md`, line numbers) and `wayfinder` (read-first step) were changed further. `explain-code` is adapted from Geoffrey Litt's [`explain-diff`](https://gist.github.com/geoffreylitt/a29df1b5f9865506e8952488eac3d524).

Everything a build needs is in the plugin.

**Codex (optional):** the tests-first handoff and the adversarial review use your local `codex` CLI (your ChatGPT plan), not the codex plugin, so Claude can run in a cloud session while Codex runs on your computer. Start `Plugins/skibidi/scripts/codex-watch.sh <owner>/<repo>` there (needs `gh`, `codex`, `git`, `jq`, logged in). Claude labels a PR `codex:tests` or `codex:review`, the script runs Codex (default models `gpt-6.1-sol` for tests, `gpt-6.1-terra` for review; override with `CODEX_TESTS_MODEL` / `CODEX_REVIEW_MODEL`) and reports on the PR. Without the script, set `Tests by: claude` and `Codex review: off` in `ORCHESTRATION.md`.

If an older standalone copy exists at `~/.claude/skills/build-flow`, remove it so `/build-flow` and `/skibidi:build-flow` don't both show up.

## Versioning and releases

Each plugin's version lives in one place: its `.claude-plugin/plugin.json`. The marketplace entries don't repeat it (if both are set, `plugin.json` wins silently).

Installed copies update only when that version changes: `/plugin marketplace update tmwang-tools` skips a commit that keeps the same version. So:

1. **Any change under a plugin's folder bumps its version** in the same PR. Before 1.0: minor (`0.4.0` → `0.5.0`) for a new stage, skill, agent, template field or changed behaviour; patch (`0.5.0` → `0.5.1`) for wording and fixes.
2. **Tag after the merge**, from `main`: `claude plugin tag Plugins/skibidi --push` creates `skibidi--v<version>` (and checks `plugin.json` against the marketplace).

`scripts/check-versions.sh [base-ref]` checks rule 1 and that no marketplace entry sets `version`; the `plugin versions` workflow runs it on every PR and every push to `main`. `claude plugin validate .` is a further local check.

**Pin a version** on a machine: `/plugin marketplace add tmwang7324/claude-code-skibidi#skibidi--v0.5.0`. **See which version a build used:** the `Plugin:` line in its `.scratch/<feature>/ORCHESTRATION.md`.

## Layout

- `.claude-plugin/marketplace.json`: the marketplace catalog
- `Plugins/skibidi/`: skills (`skills/`), agents (`agents/`), hooks (`hooks/`; tests: `python3 -m unittest discover -s Plugins/skibidi/tests`), manifest (`.claude-plugin/plugin.json`)
- `Mods/hook-activity-monitor/`: the mod plugin
- `Skills/`: a copy of my user skills from `~/.claude/skills`, not part of any plugin
- `docs/adr/`, `CONTEXT.md`: decisions and glossary for the build workflow
- `scripts/check-versions.sh`, `.github/workflows/`: release checks
