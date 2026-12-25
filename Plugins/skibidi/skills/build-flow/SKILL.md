---
name: build-flow
description: "Run the whole idea-to-explainer flow in order: setup check, grill, spikes, spec, tickets, then build. Small work: /build-flow implement <ticket> builds one ticket with TDD, an isolated code review and a commit. Large work: /build-flow run <feature> hands the build to the batch-implement skill (Sonnet sub-agents, layer by layer, a Claude + Codex review per layer reconciled by a council); with Tests by: codex, Codex writes the contract and failing tests first. Unattended: /build-flow loop <feature> builds the same tickets with no pauses, where reviewers' findings are fixed and re-checked until both reviewers are clean. One local explain-code HTML page at the end; run and loop also write a retro on the workflow. Each stage calls the existing skill. Invoke as /build-flow to plan."
argument-hint: "[implement <ticket> | run <feature> | loop <feature>]"
disable-model-invocation: false
---

# Build Flow

**Names:** this skill ships in the `skibidi` plugin, so the commands are `/skibidi:build-flow` and `/skibidi:batch-implement`, and the agents are `skibidi:implementer`, `skibidi:code-reviewer` and `skibidi:review-council`, and the Codex handoff is `skibidi:codex-tests`. This file writes them short (`/build-flow`, `implementer`).

One command for the main flow in `ask-matt`: idea, then spec, then tickets, then build each ticket test-first, review it, commit it, and explain it.

This skill is an **orchestrator**. Every stage calls an existing skill with the Skill tool and follows that skill's own instructions. Don't paraphrase or skip a called skill's steps, and don't copy its text here. When a called skill says to wait for the user, wait. Where this file says **Override**, that part replaces the called skill's own instruction.

## Entry points

- **`/build-flow`** (optionally followed by the idea): planning, stages 0 to 4, in one unbroken context window.
- **`/build-flow implement <ticket>`**: building one ticket, stages 5 and 6, in a **fresh** context (run `/clear` first). Use it for a spec with **1–2 tickets**. The ticket is a `.scratch/<feature>/issues/NN-*.md` path or an issue reference on the configured tracker.
- **`/build-flow run <feature>`**: building many tickets, in a **fresh** context on **Opus**. It calls the `batch-implement` skill (which first calls `codex-tests` when `Tests by: codex`), then Stages 6 and 7. Use it for a spec with **3 or more tickets**.
- **`/build-flow loop <feature>`**: the same build as `run`, unattended. Two Claude reviewers per layer; their findings are fixed and the same reviewers re-check, until both are clean. No Codex, no council, no pauses. Use it when you will be away, or when waiting on the Codex watcher isn't worth it.

Read which one was used from the arguments. If unsure, ask.

At the start of each stage, tell the user in one line which stage this is (for example "Stage 3: spec") and which skill it calls.

## Shared files

- **`CODEBASE.md`** (repo root): the map of where things are and how to run them, meaning commands, module → path, seams, test helpers and fixtures, and gotchas. Every entry is specific: an exact path, symbol or command plus the one detail an agent would otherwise have to dig for. No narrative, nothing one search finds, and no line cap. It is **not** the vault's `Ideas/memory.md` (decisions, written by the hook-activity-monitor mod) and not `CONTEXT.md` (domain terms) or `docs/adr/` (decisions).
  - **One writer per mode:** in `run` mode, only the orchestrator, at the curate step of each layer. In `implement` mode, the main session, at Stage 5c. Sub-agents and reviewers only suggest, through the `Codebase notes`, `Codebase gaps` and `Codebase corrections` in their reports.
- **`.scratch/<feature>/ORCHESTRATION.md`**: one per spec. It holds the ticket graph, layers, owned files per ticket, the batch start SHA, progress, and the review log. It drives a run and lets a new session resume one. The tracker stays the source of truth for whether a ticket is done.
- **Standards file**: the file `code-review`'s Standards axis reads (default `docs/agents/standards.md`). Rules promoted from review choices go here.

## Planning: `/build-flow`

### Stage 0: setup check

If `docs/agents/issue-tracker.md`, `CODEBASE.md` or a CI workflow is missing in this repo, call the Skill tool with "skibidi:setup-thomas" and finish it with the user before going on. It keeps what exists and fills the gaps; `to-spec`, `to-tickets`, `code-review` and every sub-agent depend on the result. If the user declines a piece, note it and continue, as long as the tracker file and `CODEBASE.md` exist.

If all three exist, read `CODEBASE.md`, say so in one line and continue.

### Stage 1: grill

Call the Skill tool twice, for "grilling" and "domain-modeling" (this is what `grill-with-docs` does). Ask one question at a time, as `grilling` says, until the frontier is empty and the user confirms a shared understanding. Use `CODEBASE.md` to ground questions about the existing code instead of re-exploring it.

If the `grilling` skill isn't available, stop and tell the user: it can be restored from the mattpocock/skills clone with `git show HEAD:skills/productivity/grilling/SKILL.md` into `~/.claude/skills/grilling/SKILL.md`.

**Pause:** every question waits for the user's answer.

### Stage 2: spikes (optional)

List the questions from Stage 1 that can't be settled on paper and need runnable code (a state model, business logic, a UI you have to see). If there are none, say so and skip to Stage 3.

For each one the user wants to spike, call the Skill tool with "prototype". Keep each spike throwaway, as that skill says, and bring its verdict back into this conversation.

**Pause:** ask which questions to spike, and let the user react to each prototype before moving on.

### Stage 3: spec

Call the Skill tool with "to-spec".

**Override:** build the spec from the grill results and `CODEBASE.md`, and add a short **Codebase** section: the exact paths and modules this work touches, and the commands to build, test and run it. Write the test seams the user confirms into the spec. They are confirmed **once, here**, and later stages use them without asking again.

**Pause:** `to-spec` asks the user to confirm the test seams. Wait for that.

### Stage 4: tickets

Call the Skill tool with "to-tickets".

**Override, slicing:**
- A ticket is **one unit built end to end**: everything that changes the same function or file set goes into one ticket. For example, a resolver and all its result kinds are one ticket, not one ticket per kind.
- Aim for what one agent finishes in a session, roughly 150–400 lines including tests.
- Tickets that can run at the same time must **own separate files**.
- Shared files (types, protocols, package or route registration, **shared test helpers**) go into a small **contract ticket** in an earlier layer. Later tickets only use those files. A contract ticket has its own few tests that check the pieces fit together, and existing tests stay as they are and must keep passing.

**Override, context pack:** each ticket also carries:
- **Read first:** the `CODEBASE.md` sections, ADRs and 2–4 file paths it needs
- **Owns:** the files it may create or change. Everything else is out of bounds.
- **Contract:** the exact signature or protocol it must satisfy or use
- **Seams:** the ones confirmed in Stage 3 that apply to it
- **Done when:** the acceptance criteria written as test names, plus the test command from `CODEBASE.md`
- **Tests:** the test files for those names. They are separate from **Owns**, because with `Tests by: codex` Codex writes them and the implementer may not change them.

**Override, orchestration file:** when the breakdown has 3 or more tickets, also write `.scratch/<feature>/ORCHESTRATION.md` from the template in the `batch-implement` skill. Set `Tests by: codex` unless the user says otherwise or his Codex watcher isn't running for this repo: Codex then writes the contract tickets and every ticket's failing tests in one PR before any implementer starts (see the `codex-tests` skill). With `Tests by: codex`, put the contract tickets alone in layer 1, since Codex builds them. Group the tickets into **layers**: a layer is every ticket whose blockers are all in earlier layers.

**Pause:** iterate on the breakdown until the user approves it, then publish.

**Then stop.** Tell the user the planning half is done and list the tickets in the order they unblock (frontier first). Give the next command:
- 3 or more tickets: `/clear`, switch to Opus, then `/build-flow run <feature>`. With `Tests by: codex`, this first opens the tests PR for Codex.
- 3 or more tickets, unattended: the same, but `/build-flow loop <feature>`. It overrides `Tests by: codex`, so Codex isn't needed.
- 1–2 tickets: `/clear` then `/build-flow implement <ticket>`

Don't start implementing in this context.

## Building one ticket: `/build-flow implement <ticket>`

### Stage 5a: implement

Before writing code, note the fixed point for the review: `git rev-parse HEAD`. Read `CODEBASE.md` and the ticket's context pack first.

Call the Skill tool with "implement", with the ticket as the work to build. It drives `tdd`. If the spec already records the seams (Stage 3), use them instead of asking again.

**Override:** stop before `implement`'s own "use /code-review" step and its commit. Stage 5b replaces that step, and Stage 5c does the commit.

**Pause:** confirm seams with the user (from `tdd`), only if the spec doesn't record them.

Once the build is done and the tests pass, go straight on to Stage 5b in the same turn. **Don't ask** whether to start the review. Skip it only when the user has said to, and say so at Stage 6.

### Stage 5b: isolated code review

This mode keeps the two Claude reviewers only. Codex's tests-first handoff and adversarial review, and the review council, run in `/build-flow run`, where there is a PR to hang them on.

Start **two `code-reviewer` sub-agents in parallel** (Agent tool, subagent type `skibidi:code-reviewer`), one with `axis: Standards` and one with `axis: Spec`. Each prompt contains only:
- the repo path, the fixed point SHA from 5a, and the ticket being reviewed,
- a line `Spec: <issue URL, #number or spec path>` on both axes: the spec the ticket came from, or the ticket itself if it has no parent spec. The plugin's read-first hook denies a reviewer started without it,
- the names of the `CODEBASE.md` sections for the touched modules (the reviewer reads the file itself), and for Standards the standards file,
- the instruction: "Call the Skill tool with `code-review` and run only the `<axis>` axis against this fixed point and this spec. Report as your agent definition says. Do not edit any files."

If the `code-reviewer` agent isn't installed, start one general-purpose sub-agent with the same inputs that runs the Standards axis and then the Spec axis, keeping two separate reports as `code-review` describes.

The diff must be committable for review: if the work isn't committed yet, make a local work-in-progress commit first so `git diff <fixed-point>...HEAD` shows it, and say so (Stage 5c can amend it).

Keep both reports verbatim (including the one-line summary) for Stage 6, along with which findings were fixed and which were left.

**Review report file:** before pausing, write `code review/YYYY-MM-DD-<short-slug>.md` as the **Review report** section of the `batch-implement` skill describes, including **Other issues found in the run**. Update it after the user's choices and the fixes, and give the user its path. Don't commit it unless the user asks.

**Pause:** show the user both reports unchanged, without merging or reranking. Ask which findings to fix. For each finding left, record a one-line reason. If the user tags it `rule`, add it to the standards file. Fix only the chosen findings, re-run the relevant tests, and run the full test suite once.

### Stage 5c: commit

Commit the work to the current branch, as `implement` says. Mark the ticket's acceptance criteria and status as done on the tracker (for a local ticket, tick its boxes and set its status).

Update `CODEBASE.md` with anything specific this ticket added or showed to be wrong (you are its single writer in this mode).

To build a spec with 3 or more tickets, use `/build-flow run <feature>` instead of repeating this stage.

## Building many tickets: `/build-flow run <feature>`

Call the Skill tool with "skibidi:batch-implement" for `<feature>`. With `Tests by: codex` it first runs `codex-tests` (Codex writes the contract and failing tests in a PR, Claude reviews it). Then it runs the orchestrated build layer by layer (Sonnet `implementer` sub-agents; per layer a `code-reviewer` pair plus Codex's adversarial review on the batch PR, reconciled by `review-council`; curating `CODEBASE.md`) and records every review report and review-log choice in `ORCHESTRATION.md`. When it reports that every layer is done, go to Stage 6, then Stage 7.

## Building unattended: `/build-flow loop <feature>`

Planning stays with the user: the spec and the tickets must already exist and be approved. If they don't, stop and point to `/build-flow`. An unattended build is only as good as the decisions it was given.

Set these lines in `ORCHESTRATION.md`, creating it from the template if it is missing: `Review: loop`, `Pauses: off`, `Tests by: claude`, `Codex review: off`. If a run is already in progress with other settings, ask before changing them.

Then call the Skill tool with "skibidi:batch-implement" for `<feature>`. It follows `REVIEW-LOOP.md` in place of its Stage B3. When every layer is done, go to Stage 6, then Stage 7.

## Stage 6: explain (once, after everything is built)

**What this stage makes:** one explainer page, a single self-contained HTML file (inline CSS and an inline `<script>` for the live demo and the quiz, no external dependencies) that teaches the whole change: background, intuition with diagrams, a live demo where the behaviour depends on time or state, a code walkthrough, the code review, and a quiz. It is a local file for reading in a browser, not a published page.

Do **not** run this after each ticket or layer. Fire it a single time, only after **every** code review has come back (every report received, its chosen fixes made and committed) and every ticket has been implemented and committed. If a review is still running, wait for it.

Use the repo's own `explain-code` skill if it has one (`.claude/skills/explain-code/`, for example Lab Hub's Swift version), else the plugin's `skibidi:explain-code`. Run it in **one background agent** (Agent tool, `run_in_background: true`), so the build's context stays out of the page and the session stays free. The agent starts cold, so its prompt carries everything: call the Skill tool with that skill's name on the whole range (from the first ticket's fixed point in `implement` mode, or from the batch start SHA in `ORCHESTRATION.md` in `run` mode, to `HEAD`); the spec's path; the ticket list; the merged PRs in the range, if any; every review report and the review log (below); the save path and the local-only rule (below); and the redaction rule. Tell the user it is running, and give them the file path when it reports back.

**Local HTML only, never an artifact.** Save the page as `code explanation/YYYY-MM-DD-<short-slug>.html` at the repo root, the way `explain-code` describes (the existing pages in that folder are the model). Do not publish it with an artifact tool, even if one is available, and don't commit it unless the user asks. Tell the user the file path. Publishing would also auto-arm a comment watch on the artifact, which hangs sessions, so no stage of this flow publishes an artifact or calls the artifacts `watch` tool.

Pass the explainer every code review report from this build (Stage 5b, or every layer's three reviews and council table in `batch-implement`, plus the tests PR review) and the review log, so it can add a **Code review** section (see `explain-code`). Tell it which findings were fixed, which were left, and why. Reports often quote the text they flag, so the explainer must redact any personal text, names or secrets that a report quotes before putting it on the page.

In `implement` mode, then end: name the next frontier ticket and its command, or say the feature's tickets are all done. In `run` and `loop`, go straight on to Stage 7 while the explainer is being written.

## Stage 7: retro (`run` and `loop` only)

Read [RETRO.md](RETRO.md) now and follow it. It writes one dated file on what to change in the workflow, and changes nothing else. Don't ask whether to run it. If a build stops early and the user decides not to resume it, run this stage then: a failed build has the most to teach.

Then end: the hand-back from `batch-implement` first, then the explainer's path, then the retro's Top 3, and say the feature's tickets are all done or name the ones that aren't.

## Off the main path

These skills aren't stages. Reach for them when the situation arises, then come back to the stage you were in:

- Something broke along the way: `diagnosing-bugs`.
- A merge or rebase is mid-conflict: `resolving-merge-conflicts`.
- A step only the human can do (credentials, dashboards, provisioning): `wizard`.
- A fact outside the repo is needed during grilling: `research`.
- The idea is too big and foggy for one session: use `wayfinder` instead of Stages 1 to 4, then come back in at Stage 3.
- Raw incoming issues: `triage` before Stage 5.
- Not sure which flow fits: `ask-matt`.
