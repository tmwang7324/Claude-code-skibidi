---
name: build-flow
description: "Run the whole idea-to-explainer flow in order: setup check, grill, spikes, spec, tickets, then per ticket implement with TDD, an isolated code review and commit, and one local explain-code HTML page after every code review is done. Each stage calls the existing skill. Invoke as /build-flow to plan, or /build-flow implement <ticket> to build one ticket."
argument-hint: "[implement <ticket path or issue>]"
disable-model-invocation: false
---

# Build Flow

One command for the main flow in `ask-matt`: idea, then spec, then tickets, then build each ticket test-first, review it, commit it, and explain it.

This skill is an **orchestrator**. Every stage calls an existing skill with the Skill tool and follows that skill's own instructions. Don't paraphrase or skip a called skill's steps, and don't copy its text here. When a called skill says to wait for the user, wait.

## Entry points

- **`/build-flow`** (optionally followed by the idea): planning, stages 0 to 4, in one unbroken context window.
- **`/build-flow implement <ticket>`**: building, stages 5 and 6, for one ticket, in a **fresh** context (run `/clear` first). The ticket is a `.scratch/<feature>/issues/NN-*.md` path or an issue reference on the configured tracker.

Read which one was used from the arguments. If unsure, ask.

At the start of each stage, tell the user in one line which stage this is (for example "Stage 3 of 6: spec") and which skill it calls.

## Planning: `/build-flow`

### Stage 0: setup check

If `docs/agents/issue-tracker.md` is missing in this repo, call the Skill tool with "setup-matt-pocock-skills" and finish it with the user before going on. `to-spec`, `to-tickets` and `code-review` all depend on it. If it exists, say so in one line and continue.

### Stage 1: grill

Call the Skill tool twice, for "grilling" and "domain-modeling" (this is what `grill-with-docs` does). Run the rounds with the user until the frontier is empty and the user confirms a shared understanding.

If the `grilling` skill isn't available, stop and tell the user: it can be restored from the mattpocock/skills clone with `git show HEAD:skills/productivity/grilling/SKILL.md` into `~/.claude/skills/grilling/SKILL.md`.

**Pause:** every round waits for the user's answers.

### Stage 2: spikes (optional)

List the questions from Stage 1 that can't be settled on paper and need runnable code (a state model, business logic, a UI you have to see). If there are none, say so and skip to Stage 3.

For each one the user wants to spike, call the Skill tool with "prototype". Keep each spike throwaway, as that skill says, and bring its verdict back into this conversation.

**Pause:** ask which questions to spike, and let the user react to each prototype before moving on.

### Stage 3: spec

Call the Skill tool with "to-spec".

**Pause:** `to-spec` asks the user to confirm the test seams. Wait for that.

### Stage 4: tickets

Call the Skill tool with "to-tickets".

**Pause:** iterate on the breakdown until the user approves it, then publish.

**Then stop.** Tell the user the planning half is done, list the tickets in the order they unblock (frontier first), and give the next command, for example `/clear` then `/build-flow implement .scratch/<feature>/issues/01-<slug>.md`. Don't start implementing in this context.

## Building: `/build-flow implement <ticket>`

### Stage 5a: implement

Before writing code, note the fixed point for the review: `git rev-parse HEAD`.

Call the Skill tool with "implement", with the ticket as the work to build. It drives `tdd`, which asks the user to confirm the seams before any test is written.

**Override:** stop before `implement`'s own "use /code-review" step and its commit. Stage 5b replaces that step, and Stage 5c does the commit.

**Pause:** confirm seams with the user (from `tdd`).

### Stage 5b: isolated code review

Launch **one sub-agent** (Agent tool, general-purpose) that has none of the implementation context. Its prompt contains only:

- the repo path, the fixed point SHA from 5a, and the ticket path or issue reference (the spec source),
- the instruction: "Call the Skill tool with `code-review` and run it against this fixed point and this spec. Report its `## Standards` and `## Spec` sections and its one-line summary verbatim. Do not edit any files."
- the fallback: "If you can't start sub-agents yourself, run the Standards axis and then the Spec axis one after the other, keeping two separate reports as `code-review` describes."

The diff must be committable for review: if the work isn't committed yet, make a local work-in-progress commit first so `git diff <fixed-point>...HEAD` shows it, and say so (Stage 5c can amend it).

Keep both reports verbatim (including the one-line summary) for Stage 6, even after fixes, along with which findings were fixed and which were left.

**Pause:** show the user both reports unchanged, without merging or reranking. Ask which findings to fix. Fix only those, re-run the relevant tests, and run the full test suite once.

### Stage 5c: commit

Commit the work to the current branch, as `implement` says. Mark the ticket's acceptance criteria and status as done on the tracker (for a local ticket, tick its boxes and set its status).

When building several tickets in one go, repeat 5a to 5c for each ticket (or run 5b once across the batch from the first fixed point), and hold Stage 6 until the last one.

### Stage 6: explain (once, after everything is built)

**What this stage makes:** one explainer page, a single self-contained HTML file (inline CSS and an inline `<script>` for the live demo and the quiz, no external dependencies) that teaches the whole change: background, intuition with diagrams, a live demo where the behaviour depends on time or state, a code walkthrough, the code review, and a quiz. It is a local file for reading in a browser, not a published page.

Do **not** run this after each ticket. Fire it a single time, only after **every** code review in the batch has come back (every Stage 5b report received, its chosen fixes made and committed) and every ticket in the batch (or the whole feature, for a small app) has been implemented and committed. If a review is still running, wait for it.

If an `explain-code` skill is available, call the Skill tool with "explain-code" on the whole range from the first ticket's fixed point to `HEAD` (`<first-fixed-point>..HEAD`). If it isn't available, say so in one line and skip.

**Local HTML only, never an artifact.** Save the page as `code explanation/YYYY-MM-DD-<short-slug>.html` at the repo root, the way `explain-code` describes (the existing pages in that folder are the model). Do not publish it with an artifact tool, even if one is available, and don't commit it unless the user asks. Tell the user the file path. Publishing would also auto-arm a comment watch on the artifact, which hangs sessions, so no stage of this flow publishes an artifact or calls the artifacts `watch` tool.

Pass the explainer the code review reports from every Stage 5b run in this batch, so it can add a **Code review** section (see `explain-code`). This happens on every workflow execution. Tell the explainer which findings were fixed and which were left. Reports often quote the text they flag, so the explainer must redact any personal text, names or secrets that a report quotes before putting it on the page.

Then end: name the next frontier ticket and its command, or say the feature's tickets are all done.

## Off the main path

These skills aren't stages. Reach for them when the situation arises, then come back to the stage you were in:

- Something broke along the way: `diagnosing-bugs`.
- A merge or rebase is mid-conflict: `resolving-merge-conflicts`.
- A step only the human can do (credentials, dashboards, provisioning): `wizard`.
- A fact outside the repo is needed during grilling: `research`.
- The idea is too big and foggy for one session: use `wayfinder` instead of Stages 1 to 4, then come back in at Stage 3.
- Raw incoming issues: `triage` before Stage 5.
- Not sure which flow fits: `ask-matt`.
