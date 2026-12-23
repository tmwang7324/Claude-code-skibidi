---
name: setup-thomas
description: "Set up a repo for the build workflow, or fill the gaps in one: CI pipeline, issue tracker, CODEBASE.md, CONTEXT.md and the standards file, sorting an existing CLAUDE.md into them. Use when a repo is new or missing any of these, or when another skill needs docs/agents/ and it isn't there."
---

# Setup Thomas

Give a repo the five things the other skills read, keeping whatever is already there:

| Piece | Where | Who reads it |
|---|---|---|
| CI pipeline | `.github/workflows/ci.yml` | every PR; agents that can't run the toolchain themselves |
| Issue tracker | `docs/agents/issue-tracker.md` (plus `triage-labels.md`, `domain.md`) | `to-spec`, `to-tickets`, `code-review`, `triage`, `wayfinder` |
| Repo map | `CODEBASE.md` | `build-flow`, implementers, reviewers |
| Glossary | `CONTEXT.md` | the Spec reviewer, `domain-modeling`, `tdd` |
| Standards file | `docs/agents/standards.md` | the Standards reviewer |

Adapted from Matt Pocock's `setup-matt-pocock-skills` (MIT, see `LICENSE-mattpocock`). It writes the same `docs/agents/` files, so a repo set up with that skill counts as already having a tracker.

## 1. Detect

Look for each piece, including under other names, and mark it **present**, **partial** or **missing**:

- **CI:** `.github/workflows/`, `.gitlab-ci.yml`, `.circleci/`, `Jenkinsfile`. CI that never runs the tests is partial.
- **Issue tracker:** `docs/agents/issue-tracker.md`; then `git remote -v`, and `.scratch/*/issues/` for local tickets.
- **Repo map:** `CODEBASE.md`, `ARCHITECTURE.md`, `docs/architecture*`.
- **Glossary:** `CONTEXT.md`, `CONTEXT-MAP.md`.
- **Standards:** `docs/agents/standards.md`, `STANDARDS.md`, `CODING_STANDARDS.md`, `CONTRIBUTING.md`, in any letter case.
- **Agent instructions:** `CLAUDE.md`, `AGENTS.md`. Read them in full.

Also read the manifests (`Package.swift`, `project.yml`, `Cargo.toml`, `package.json`, `pyproject.toml`) for the languages and commands, and check whether the repo is public (it decides what CI costs).

**A present piece stays where it is and keeps its content.** If it lives at another path, the pointers in step 5 name that path; a second copy would drift. For a partial piece, propose only the additions.

Done when all five pieces have a status and a path. Show them as one table. If all five are present and `CLAUDE.md` holds nothing to sort, say so and stop.

## 2. Sort CLAUDE.md

Skip this step if there is no `CLAUDE.md` (or `AGENTS.md`), or if it holds only pointers.

Give every section or rule exactly one destination:

| Content | Goes to |
|---|---|
| What a project-specific word means | `CONTEXT.md` |
| Commands, module and file locations, how parts connect, gotchas | `CODEBASE.md` |
| How code must be written, tested, named or logged | the standards file |
| A choice with its reason ("we use X because Y") | `docs/adr/NNNN-<slug>.md` |
| How the agent must behave (tone, permissions, git rules, workflow), and what the project is | stays in `CLAUDE.md` |

- **Move, don't copy.** Moved text leaves `CLAUDE.md`, and the pointer from step 5 takes its place. Keep the owner's wording for rules.
- **`CLAUDE.md` loads every turn; the others load only when a skill reads them.** So a rule that must hold on every turn stays, even if it reads like a standard.
- **Check facts against the repo as you move them.** Where a path or command no longer exists, move the corrected version and list the correction.
- Content that fits no row stays put.

Done when every section has a destination, in a table you can show: section → destination.

## 3. Draft what's missing

- **Issue tracker.** A GitHub remote means GitHub Issues: take it without asking, and name it in the draft. GitLab likewise. With no remote, or signs of another tracker, ask. Start from [issue-tracker-github.md](issue-tracker-github.md), [issue-tracker-gitlab.md](issue-tracker-gitlab.md) or [issue-tracker-local.md](issue-tracker-local.md); for any other tracker, write it from the user's description. Add [domain.md](domain.md), and [triage-labels.md](triage-labels.md) with its default labels if the `triage` skill is available.
- **`CODEBASE.md`.** One scan of the repo: build, test and run commands, module → path, main seams and entry points, test helpers and fixtures, gotchas. Each entry is an exact path, symbol or command plus the one detail an agent would otherwise dig for. Run each command; label any you couldn't run as unverified, with the reason.
- **`CONTEXT.md`.** A glossary only: a title, one or two sentences on the project, then `## Language` with entries of the form `**Term**:`, a one or two sentence definition, and `_Avoid_: synonyms`. Take terms from `CLAUDE.md`, the README and names the code uses consistently. A term whose meaning you had to guess goes to the user as a question. No real terms yet: write the title and description, and leave `## Language` empty.
- **Standards file.** Rules from `CLAUDE.md` and from docs the owner wrote, plus one line naming each formatter or linter config that already enforces style. With no source for rules, write only the heading and the line `No rules recorded yet. Reviews add them here.` The owner decides the standards, so patterns you only noticed in the code are suggestions to raise, not rules to write.
- **CI pipeline.** Follow [ci.md](ci.md).

## 4. Confirm

Show one draft: the status table, the `CLAUDE.md` sort table with the resulting `CLAUDE.md`, each new file (the outline is enough for a long `CODEBASE.md`), and the full workflow file. Ask only the questions still open, then wait for a go-ahead before writing.

## 5. Write

Write the approved files. Then put the pointers in `CLAUDE.md`, or in `AGENTS.md` if that is the only one there; with neither, create `CLAUDE.md`. Update an existing `## Agent skills` section in place, and leave the sections around it alone. Name the paths actually used, and include only the lines whose file exists:

```markdown
## Agent skills

- **Repo map:** `CODEBASE.md`. Read it before searching for code or guessing a command.
- **Glossary:** `CONTEXT.md`. Use its terms in code, tickets and tests. Decisions are in `docs/adr/`. How to use both: `docs/agents/domain.md`.
- **Standards:** `docs/agents/standards.md`. Read it before writing or reviewing code.
- **Issue tracker:** <where issues live>. See `docs/agents/issue-tracker.md`.
- **Triage labels:** <default or custom>. See `docs/agents/triage-labels.md`.
- **CI:** `.github/workflows/ci.yml` runs <what> on every PR.
```

Then compare the old `CLAUDE.md` with the new files line by line: every line removed must be findable in its destination.

## 6. Prove the CI

A workflow file isn't a pipeline until it has run. With the user's go-ahead, commit on a branch, push and open a PR (a push to a branch other than the default doesn't trigger the workflow), then read the result.

- **Green:** add the CI line to `CODEBASE.md`.
- **Red because of the workflow** (missing tool, wrong path, wrong runner): fix it and push again.
- **Red because the code or tests were already broken:** report the failures and leave them red. Skipping them would hide what CI is for.

Without a go-ahead, say plainly that CI is written but has never run.

Finish with what was created, what was kept, what moved out of `CLAUDE.md`, and the CI result. Suggest making the CI job a required check on the default branch; only the owner can turn that on.
