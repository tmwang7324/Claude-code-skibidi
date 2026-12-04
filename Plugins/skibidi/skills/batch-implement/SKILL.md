---
name: batch-implement
description: "Build many tickets in one session as an orchestrator: Sonnet implementer sub-agents in their own worktrees, layer by layer through the ticket graph, one parallel Standards + Spec code review per layer, and CODEBASE.md kept current. Use for a large change or a spec with 3+ tickets, via /build-flow run <feature> or directly as /batch-implement <feature or tickets>. For one or two tickets use implement instead."
argument-hint: "<feature> | <ticket refs>"
disable-model-invocation: false
---

# Batch Implement

**Names:** this skill ships in the `skibidi` plugin, so the commands are `/skibidi:build-flow` and `/skibidi:batch-implement`, and the agents are `skibidi:implementer` and `skibidi:code-reviewer`. This file writes them short (`/build-flow`, `implementer`).

You are the **orchestrator**. You don't write feature code yourself. You start sub-agents, merge their work, run the reviews, and keep the shared files current. Keep your own context small: work from `ORCHESTRATION.md` and the sub-agents' short reports, not from their full output.

Needs the `skibidi:implementer` and `skibidi:code-reviewer` agents, which ship in the same plugin. If either is missing, say so and use a general-purpose sub-agent with that agent's instructions pasted into its prompt.

At the start of each stage, tell the user in one line which stage this is (for example "Stage B2: layer 1 of 3, 2 implementers").

## Shared files

- **`CODEBASE.md`** (repo root): the map of where things are and how to run them, meaning commands, module → path, seams, test helpers and fixtures, and gotchas. Every entry is specific: an exact path, symbol or command plus the one detail an agent would otherwise have to dig for. No narrative, nothing one search finds, and no line cap. **You are its only writer** during a batch, at Stage B4. Sub-agents and reviewers only suggest, through the `Codebase notes`, `Codebase gaps` and `Codebase corrections` in their reports.
- **`.scratch/<feature>/ORCHESTRATION.md`**: the ticket graph, layers, owned files, the batch's start SHA, progress, and the review log (template at the end). It lets a new session resume a batch. The tracker stays the source of truth for whether a ticket is done.
- **Standards file**: the file `code-review`'s Standards axis reads (default `docs/agents/standards.md`). Rules promoted from review choices go here.

## Review report

Every review produces a Markdown file at the repo root, `code review/YYYY-MM-DD-<short-slug>.md`, one per run. You write it, because reviewers are read-only. Create it as soon as the reports are back, before pausing for choices, and update it after every choice, fix and later layer.

It is self-contained, so someone who never saw the chat can act on it:
- where things stand: what was built, test results, commits, what is waiting on the user
- for each layer, the range reviewed and both reports, with the status of each finding (open, fixed with its commit, or left with the reason)
- every **Location** bullet gives line numbers as well as the file (`path:line` or `path:start-end`, for each file named), including in your own summaries of findings and in the other issues. Never a bare file, a function name alone or `~`. Say which commit the numbers are from; if a reviewer left them out, read the file at that commit and add them
- **Other issues found in the run:** everything else that went wrong, looked wrong or stayed unchecked, from you or any sub-agent: blocked or retried tickets, failing or skipped tests, tool or setup problems, work outside owned files, stale docs, skipped reviews and unverified assumptions. Add each as it happens. Write "None" if there were none.

Redact secrets, names and personal text that a report quotes. Don't commit the file unless the user asks.

## Stage B1: start

1. Read `CODEBASE.md` and the spec. If `CODEBASE.md` is missing, stop and suggest `/build-flow` (its Stage 0 seeds it), or seed it now from one quick scan if the user prefers.
2. Read `.scratch/<feature>/ORCHESTRATION.md`.
   - **It exists and records a batch in progress:** resume from the first layer that isn't done.
   - **It exists and nothing has started:** record the start SHA (`git rev-parse HEAD`).
   - **It doesn't exist** (called directly with tickets): build it from the tickets' "blocked by" links. Every ticket needs a context pack (read first, owns, contract, seams, done when). Fill missing ones from the spec and `CODEBASE.md`. Tickets in the same layer must own separate files. If two would share a file, propose a small contract ticket in an earlier layer. **Pause:** show the user the layers and owned files and wait for approval.
3. Show the user the layers in one short list and start.

## Stage B2: implement a layer

Record the layer's fixed point in `ORCHESTRATION.md` (`git rev-parse HEAD`, before any merge).

For every ticket in the layer, start one **`implementer` sub-agent** (Agent tool, subagent type `skibidi:implementer`, isolation `worktree`) in parallel. Each prompt contains only:
- the ticket reference and its context pack
- the spec reference and its confirmed test seams
- the `CODEBASE.md` sections its context pack names

When they report:
- **Done:** merge each worktree's branch into the batch's branch **in ticket order**. Because the tickets own separate files, the merges are clean. If one isn't, stop and show the user.
- **Blocked on a shared file:** make the change once yourself, or start one implementer for a small contract-fix ticket. Then restart the blocked ticket.
- **Blocked on a seam, or after 3 failed attempts:** show the user the report and ask whether to retry with more context, change the ticket, or skip it.

After merging, run the full test suite once with the command from `CODEBASE.md`.

Once the suite passes, go straight on to Stage B3 in the same turn. **Don't ask** whether to start the review. Skip a layer's review only when the user has said to, and record that in `ORCHESTRATION.md`'s review log.

## Stage B3: review the layer

Start **two `code-reviewer` sub-agents in parallel** (subagent type `skibidi:code-reviewer`), one with `axis: Standards` and one with `axis: Spec`. Each prompt contains only:
- the repo path, the layer's fixed point SHA, the spec reference, and this layer's tickets
- the `CODEBASE.md` sections for the touched modules, and for Standards the standards file
- the instruction: "Call the Skill tool with `code-review` and run only the `<axis>` axis against this fixed point and this spec. Report as your agent definition says. Do not edit any files."

Then write or update the **Review report** file, and:
- **Spec findings: fix them automatically.** Start one `implementer` sub-agent with the findings (their location, why and fix). It may only change files that this layer's tickets own, and the full test suite must pass afterwards. Any finding that needs another file, or whose fix breaks the suite, goes to the user instead.
- **Standards findings: pause.** Show the user the Standards report unchanged, without merging or reranking. For each finding the user chooses **fix** or **leave** with a one-line reason, and may tag a "leave" as **`rule`**. Start one `implementer` sub-agent to make the chosen fixes, then run the full suite.

Record every choice in `ORCHESTRATION.md`'s **Review log** for the layer: finding ID, fix or leave, reason, and `rule` if tagged. Add each `rule` to the standards file in the user's words, so later Standards reviews stop flagging it.

Keep both reports verbatim, in the review report file, for the explainer at the end. Update the file's finding statuses before going on.

## Stage B4: curate

Merge the layer's `Codebase notes`, `Codebase gaps` and `Codebase corrections` into `CODEBASE.md`: add what's specific and new, fix what the reviewers showed to be wrong, and delete duplicates and stale entries. Commit `CODEBASE.md` and the standards file.

Mark the layer's tickets done on the tracker, and update `ORCHESTRATION.md`.

## Stage B5: next layer, then hand back

Repeat B2 to B4 for each layer. When every layer is done:
- Set `Status: done` in `ORCHESTRATION.md`.
- Bring the review report file up to date.
- Tell the user, in a few lines, what was built, the tickets closed, the review choices made, and the report's path.
- **Called from `/build-flow run`:** return there. It runs Stage 6, the explainer, with the batch's start SHA, every review report and the review log.
- **Called directly:** offer to run `explain-code` once on the range from the start SHA to `HEAD`, as a local HTML file (never an artifact), passing it every review report and the review log.

## Template: `.scratch/<feature>/ORCHESTRATION.md`

```markdown
# Orchestration: <feature>

Spec: <path or issue>
Batch start SHA: <set at B1>
Status: planned | running | done

## Layers

### Layer 1 (fixed point: <SHA>)
| Ticket | Owns | Blocked by | Status |
|---|---|---|---|
| <ref> Contract: <shared pieces> | <paths> | none | todo |

### Layer 2 (fixed point: <SHA>)
| Ticket | Owns | Blocked by | Status |
|---|---|---|---|
| <ref> <slice> | <paths> | <ref> | todo |

## Review log

### Layer 1
| Finding | Axis | Choice | Reason | Rule |
|---|---|---|---|---|
| S1 | Standards | leave | <one line> | rule |
| P1 | Spec | fixed (auto) | | |
```
