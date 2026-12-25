---
name: batch-implement
description: "Build many tickets in one session as an orchestrator: Sonnet implementer sub-agents in their own worktrees, layer by layer through the ticket graph, a three-way review per layer (Claude Standards + Claude Spec + Codex adversarial on the PR, reconciled by a review council), and CODEBASE.md kept current. With Tests by: codex, Codex writes the contract and failing tests first via codex-tests. Use for a large change or a spec with 3+ tickets, via /build-flow run <feature>, /build-flow loop <feature> (unattended: review, fix, re-check until clean, no Codex or council) or directly as /batch-implement <feature or tickets>. For one or two tickets use implement instead."
argument-hint: "<feature> | <ticket refs>"
disable-model-invocation: false
---

# Batch Implement

**Names:** this skill ships in the `skibidi` plugin, so the commands are `/skibidi:build-flow` and `/skibidi:batch-implement`, and the agents are `skibidi:implementer`, `skibidi:code-reviewer` and `skibidi:review-council`. This file writes them short (`/build-flow`, `implementer`).

You are the **orchestrator**. Run this in a main session on **Opus**: you make the final call on every fix. You don't write feature code yourself. You start sub-agents, merge their work, run the reviews, and keep the shared files current. Keep your own context small: work from `ORCHESTRATION.md` and the sub-agents' short reports, not from their full output.

Needs the `skibidi:implementer`, `skibidi:code-reviewer` and `skibidi:review-council` agents, which ship in the same plugin. If any is missing, say so and use a general-purpose sub-agent with that agent's instructions pasted into its prompt.

At the start of each stage, tell the user in one line which stage this is (for example "Stage B2: layer 1 of 3, 2 implementers").

## Shared files

- **`CODEBASE.md`** (repo root): the map of where things are and how to run them, meaning commands, module → path, seams, test helpers and fixtures, and gotchas. Every entry is specific: an exact path, symbol or command plus the one detail an agent would otherwise have to dig for. No narrative, nothing one search finds, and no line cap. **You are its only writer** during a batch, at Stage B4. Sub-agents and reviewers only suggest, through the `Codebase notes`, `Codebase gaps` and `Codebase corrections` in their reports.
- **`.scratch/<feature>/ORCHESTRATION.md`**: the ticket graph, layers, owned files, the batch's start SHA, progress, and the review log (template at the end). It lets a new session resume a batch. The tracker stays the source of truth for whether a ticket is done.
- **Standards file**: the file `code-review`'s Standards axis reads (default `docs/agents/standards.md`). Rules promoted from review choices go here.

## Read-first hook

The plugin's hook (`hooks/read_first.py`) denies a sub-agent's tool calls until it has read `CONTEXT.md` and `CODEBASE.md` in full, so don't paste either file into a prompt. Every read costs the whole file, which is one more reason to keep `CODEBASE.md` pruned at Stage B4.

## Review report

Every review produces a Markdown file at the repo root, `code review/YYYY-MM-DD-<short-slug>.md`, one per run. You write it, because reviewers are read-only. Create it as soon as the reports are back, before pausing for choices, and update it after every choice, fix and later layer.

It is self-contained, so someone who never saw the chat can act on it:
- where things stand: what was built, test results, commits, what is waiting on the user
- for each layer, the range reviewed, all three reports and the council's table, with the status of each finding (open, fixed with its commit, or left with the reason)
- every **Location** bullet gives line numbers as well as the file (`path:line` or `path:start-end`, for each file named), including in your own summaries of findings and in the other issues. Never a bare file, a function name alone or `~`. Say which commit the numbers are from; if a reviewer left them out, read the file at that commit and add them
- **Other issues found in the run:** everything else that went wrong, looked wrong or stayed unchecked, from you or any sub-agent: blocked or retried tickets, failing or skipped tests, tool or setup problems, work outside owned files, stale docs, skipped reviews and unverified assumptions. Add each as it happens. Write "None" if there were none.

Redact secrets, names and personal text that a report quotes. Don't commit the file unless the user asks.

## Review mode

`Review:` in `ORCHESTRATION.md` picks how each layer is reviewed (missing means `council`):
- **`council`**: Stage B3 below, with its pauses.
- **`loop`**: read [REVIEW-LOOP.md](REVIEW-LOOP.md) now, and follow it wherever this file says Stage B3.

With `Pauses: off`, skip every **Pause** and every "ask the user" in this file: decide, log the choice with its reason, and go on. The stops listed in `REVIEW-LOOP.md` still apply. Skip the batch PR too unless the user asked for one.

## Git checks

Both review modes. Reviewers work in your checkout, and one once left HEAD detached: two commits landed on no branch, the push sent nothing, and the user was told it was pushed.

- **After every sub-agent report, and before every commit or merge of yours:** run `git status -sb`. The first line must name the batch branch, and nothing you didn't change may be modified. If it says `HEAD (no branch)`, don't commit: `git switch <batch branch>`. If you had already committed there, first `git branch rescue`, then switch and `git merge --ff-only rescue`. Log it under **Other issues found in the run**.
- **After every push:** read the push's full output (no `-q`, no `| tail`), then run `git status -sb`. Say it is pushed only when the first line shows `<batch branch>...origin/<batch branch>` with no `[ahead n]`.

## Stage B1: start

1. Read `CODEBASE.md` and the spec. If `CODEBASE.md` is missing, stop and suggest `/build-flow` (its Stage 0 seeds it), or seed it now from one quick scan if the user prefers.
2. Read `.scratch/<feature>/ORCHESTRATION.md`.
   - **It exists and records a batch in progress:** resume from the first layer that isn't done.
   - **It exists and nothing has started:** record the start SHA (`git rev-parse HEAD`).
   - **It doesn't exist** (called directly with tickets): build it from the tickets' "blocked by" links. Every ticket needs a context pack (read first, owns, contract, seams, done when). Fill missing ones from the spec and `CODEBASE.md`. Tickets in the same layer must own separate files. If two would share a file, propose a small contract ticket in an earlier layer. **Pause:** show the user the layers and owned files and wait for approval.
3. **Tests by.** Read `Tests by:` in `ORCHESTRATION.md` (missing means `claude`).
   - `codex`: if the tests PR isn't merged yet, call the Skill tool with `skibidi:codex-tests` for this feature and continue only once it hands back. The contract tickets are then already built, so mark them done and start at the first layer after them.
   - `claude`: implementers write their own tests, as before.
4. **Batch PR.** Push the batch branch and open a **draft PR** for it (or reuse the one under `Batch PR:`), and record its number under `Batch PR:`. Codex's adversarial review runs on this PR. If the watcher isn't running for this repo, record `Codex review: off` and skip the Codex parts of B3.
5. **Record the run.** Set `Plugin:` to this plugin's version and commit: the `version` in `.claude-plugin/plugin.json` two folders up from this skill's base directory, and that folder's `git rev-parse --short HEAD` if it is a git checkout (else `unknown`). `Review:`, `Pauses:` and `Codex review:` record how the run was reviewed, so fill in any that are missing with the values you are using. When resuming, keep the first `Plugin:` value; if the version changed since, add the new one after a comma.
6. Show the user the layers in one short list and start.

## Stage B2: implement a layer

Record the layer's fixed point in `ORCHESTRATION.md` (`git rev-parse HEAD`, before any merge).

For every ticket in the layer, start one **`implementer` sub-agent** (Agent tool, subagent type `skibidi:implementer`, isolation `worktree`) in parallel. Each prompt contains only:
- the ticket reference and its context pack
- the spec reference and its confirmed test seams
- the names of the `CODEBASE.md` sections its context pack lists (names only: the agent reads the file itself)
- `Tests by: codex` or `claude`, and for `codex` the ticket's `Tests` paths

**A chain of tickets** (each one blocked by the one before, often sharing files) gains nothing from parallel agents. With `Review: loop`, group up to 4 of them into one layer with one implementer that works them in order, one commit per ticket.

When they report, run the **Git checks**, then:
- **Done:** merge each worktree's branch into the batch's branch **in ticket order**. Because the tickets own separate files, the merges are clean. If one isn't, stop and show the user.
- **Blocked on a shared file:** make the change once yourself, or start one implementer for a small contract-fix ticket. Then restart the blocked ticket.
- **Blocked on a given test** (`Tests by: codex`): don't change the test. Show the user the report; the test goes back to Codex (a `## Round <n> fixes` entry in `CODEX-TESTS.md` naming the test and the spec point, then a `codex:tests` label on the tests PR) or the user changes the spec.
- **Blocked on a seam, or after 3 failed attempts:** show the user the report and ask whether to retry with more context, change the ticket, or skip it.

After merging, run the full test suite once with the command from `CODEBASE.md`.

Once the suite passes, go straight on to Stage B3 in the same turn. **Don't ask** whether to start the review. Skip a layer's review only when the user has said to, and record that in `ORCHESTRATION.md`'s review log.

## Stage B3: review the layer

Three reviewers look at the layer independently, then a council settles what to fix. You act on the council's verdicts.

**1. Start all three at once:**
- **Two `code-reviewer` sub-agents in parallel** (subagent type `skibidi:code-reviewer`), one with `axis: Standards` and one with `axis: Spec`. Each prompt contains only:
  - the repo path, the layer's fixed point SHA, and this layer's tickets
  - a line `Spec: <issue URL, #number or spec path>`, on **both** axes: the ticket that holds the spec's decisions. The read-first hook denies a reviewer started without it, and makes the reviewer fetch that ticket before it reviews
  - the names of the `CODEBASE.md` sections for the touched modules, and for Standards the standards file
  - the instruction: "Call the Skill tool with `skibidi:code-review` and run only the `<axis>` axis against this fixed point and this spec. Report as your agent definition says. Do not edit any files."
- **Codex adversarial review** (unless `Codex review: off`): push the batch branch, then post one comment on the batch PR, then add the label **`codex:review`** to it:
  ```
  /codex-review focusing on layer <n> (<fixed point>..<HEAD short SHA>): <the layer's riskiest area in one line, e.g. state restore after relaunch>
  ```
  The watcher on Thomas's computer (see `codex-tests`) runs the local `codex` CLI on the PR's diff against its base, with the focus from your `/codex-review` comment and the stance from the repo's `AGENTS.md` (`## Code Review Rules`). It posts one comment starting `## Codex adversarial review`, with findings already numbered `X1, X2…`, and swaps the label to `codex:done` (or `codex:failed`). Wait the way `codex-tests` Stage T2 describes, up to **20 minutes** (subscribe to the PR; the comment wakes you). Use the comment as Codex's report. No findings in it means a clean pass. On `codex:failed` or no answer in time, record "Codex review failed or timed out" under **Other issues found in the run** and go on with two reports.

**2. Council.** Start one **`review-council` sub-agent** (subagent type `skibidi:review-council`) with: the repo path, the fixed point and `HEAD`, the spec reference, this layer's tickets with their `Owns` and `Tests`, the standards file, and the three reports verbatim. It returns one table with a verdict per finding (`fix`, `leave`, `reject`, `ask`).

Run the **Git checks** once the reviewers and the council have reported. Then write or update the **Review report** file with the three reports and the council's table, and act on the verdicts:
- **`fix`, when the finding came from Spec, or two or more reviewers agree on it:** fix it automatically. Start one `implementer` sub-agent with those council entries (location, decision). It may only change files that this layer's tickets own, never a `Tests` path, and the full test suite must pass afterwards. A fix that needs another file, or breaks the suite, goes to the user.
- **`fix` from a single reviewer (Standards or Codex), `leave`, and `ask`: pause.** Show the user the council's table, then the three reports unchanged, without merging or reranking. For each, the user chooses **fix** or **leave** with a one-line reason, and may tag a "leave" as **`rule`**. Start one `implementer` sub-agent to make the chosen fixes, then run the full suite.
- **`reject`:** record it with the council's reason. If the user disagrees, treat it as a `fix`.
- **A council `ask` about a given test** goes back to Codex as a new round in `CODEX-TESTS.md` plus the `codex:tests` label, or to the user; implementers never edit it.

You may overrule the council on any entry, with a one-line reason in the review log.

Record every choice in `ORCHESTRATION.md`'s **Review log** for the layer: council ID, its source IDs, fix or leave or reject, reason, and `rule` if tagged. Add each `rule` to the standards file in the user's words, so later Standards reviews stop flagging it. If a Codex finding was left as a standing choice, also add a line to the `## Code Review Rules` in `AGENTS.md`, so Codex stops flagging it.

Keep all three reports and the council's table verbatim, in the review report file, for the explainer at the end. Update the file's finding statuses before going on.

## Stage B4: curate

Merge the layer's `Codebase notes`, `Codebase gaps` and `Codebase corrections` into `CODEBASE.md`: add what's specific and new, fix what the reviewers showed to be wrong, and delete duplicates and stale entries. Commit `CODEBASE.md` and the standards file.

Mark the layer's tickets done on the tracker, and update `ORCHESTRATION.md`.

## Stage B5: next layer, then hand back

Repeat B2 to B4 for each layer. When every layer is done:
- Set `Status: done` in `ORCHESTRATION.md`.
- Bring the review report file up to date, mark the batch PR ready for review, and give the user its link once the last push passes the **Git checks**. Don't merge it unless the user says so.
- Tell the user, in a few lines, what was built, the tickets closed, the review choices made, and the report's path.
- **Called from `/build-flow run` or `loop`:** return there and go on in the same turn. It runs Stage 6, the explainer, with the batch's start SHA, every review report and the review log, then Stage 7, the retro.
- **Called directly:** offer to run `skibidi:explain-code` (or the repo's own `explain-code`) once on the range from the start SHA to `HEAD`, in one background agent as `build-flow`'s Stage 6 describes: a local HTML file (never an artifact), with the spec, the tickets, the batch PR, every review report, council table and the review log in its prompt. Offer a retro too, from `build-flow`'s `RETRO.md`.

## Template: `.scratch/<feature>/ORCHESTRATION.md`

```markdown
# Orchestration: <feature>

Spec: <path or issue>
Batch start SHA: <set at B1; with Tests by: codex, the tests PR's merge SHA>
Status: planned | running | done
Plugin: skibidi <version> (<commit or unknown>)
Review: council | loop
Pauses: on | off
Tests by: codex | claude
Tests PR: <number, branch; only with Tests by: codex>
Batch PR: <number>
Codex review: on | off
Codex models: tests gpt-6.1-sol, review gpt-6.1-terra (the watcher's defaults; check the model named in its comments)

## Layers

### Layer 1 (fixed point: <SHA>)
| Ticket | Owns | Tests | Blocked by | Status |
|---|---|---|---|---|
| <ref> Contract: <shared pieces> | <paths> | <paths> | none | todo |

### Layer 2 (fixed point: <SHA>)
| Ticket | Owns | Tests | Blocked by | Status |
|---|---|---|---|---|
| <ref> <slice> | <paths> | <paths> | <ref> | todo |

## Review log

### Layer 1
| Council ID | Sources | Choice | Reason | Rule |
|---|---|---|---|---|
| C1 | S1 | leave | <one line> | rule |
| C2 | P1, X2 | fixed (auto) | | |
| C3 | X1 | reject | <council's reason> | |
```
