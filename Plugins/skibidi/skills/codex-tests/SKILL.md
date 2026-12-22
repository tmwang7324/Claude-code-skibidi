---
name: codex-tests
description: "Tests-first handoff to Codex for a build-flow feature: Codex (Thomas's local Codex CLI on his ChatGPT subscription, driven by the codex-watch script) writes the contract layer and the failing tests for every ticket in one PR, and Claude reviews that PR before any code is built on top. Called by /build-flow run when ORCHESTRATION.md says Tests by: codex, or directly as /codex-tests <feature>. Also sets up the repo's AGENTS.md so Codex can do the adversarial review in batch-implement."
argument-hint: "<feature>"
disable-model-invocation: false
---

# Codex Tests

**Names:** this skill ships in the `skibidi` plugin, so it is `/skibidi:codex-tests`. This file writes the plugin's names short.

Codex writes the tests and the contract; Claude checks them and then builds the code that makes them pass. A stronger model sets the target, and a different model family checks it, so a mistake has to get past two of them.

**Why a watcher and not the codex plugin or `@codex`:** this flow runs in cloud sessions, where the `codex` plugin and a ChatGPT login aren't available. The `@codex` GitHub integration can't be trusted to use the models Thomas wants (it showed an older model). So Opus only talks to GitHub: it opens a PR and puts a **label** on it. A small script, `scripts/codex-watch.sh`, runs on Thomas's own computer, sees the label, runs the local `codex` CLI with the model he picked, and pushes or comments the result back. Claude never calls the OpenAI API here.

## Needs (check once, in Stage T0)

- **The watcher is running** on Thomas's computer for this repo: `Plugins/skibidi/scripts/codex-watch.sh <owner>/<repo>` (needs `gh`, `codex`, `git`, `jq`, all logged in). Only Thomas can start it, and it can't be seen from a cloud session. If a labeled PR gets no `codex:done` or `codex:failed` label and no comment within 5 minutes, say it's probably not running and give that command.
- **Models** are set by the script's defaults, `gpt-6.1-sol` for writing tests and `gpt-6.1-terra` for review, and recorded in `ORCHESTRATION.md` under `Codex models:`. The watcher posts the model in each of its comments; check it matches. To change one, Thomas sets `CODEX_TESTS_MODEL` or `CODEX_REVIEW_MODEL` before starting the script.
- `AGENTS.md` at the repo root holds the sections from `agents-md-template.md` (next to this file). Codex reads `AGENTS.md`, so this is where it learns the repo's test command and the adversarial review rules.
- `.scratch/<feature>/ORCHESTRATION.md` exists with `Tests by: codex`, and every ticket has its context pack (Read first, Owns, Tests, Contract, Seams, Done when).

## Stage T0: set up

1. Read `ORCHESTRATION.md`, the spec, and `CODEBASE.md`.
2. If `ORCHESTRATION.md` records a tests PR that is already merged, say so and return. If it records one still open, go to Stage T2.
3. If `AGENTS.md` is missing, or lacks the `## Tests` or `## Code Review Rules` sections, add them from `agents-md-template.md`, filling in the test command from `CODEBASE.md`. Keep anything already there.

## Stage T1: hand off to Codex

1. From the batch's base, create the branch `codex/<feature>-tests`.
2. Write `.scratch/<feature>/CODEX-TESTS.md`, the brief Codex works from. It is self-contained:
   - the spec reference, and the user stories and decisions the tests must cover
   - the **contract ticket(s)** in full: Codex builds these completely (types, protocols, registration, shared test helpers) with their own tests, so later tickets have something to compile against
   - for **every other ticket**: its `Tests` paths, its `Done when` test names, its seams, and its `Contract`. Codex writes those tests and nothing in that ticket's `Owns`
   - the test command from `CODEBASE.md`, and the rule: **contract tests pass, every other new test fails for the right reason** (missing behaviour, not a compile or import error, unless the language makes that impossible; then say which tests can't compile yet and why)
   - the boundary: Codex changes only the contract tickets' `Owns`, the tickets' `Tests` paths, and `.scratch/<feature>/CODEX-NOTES.md`, where it lists anything in the spec it found ambiguous and how it read it
3. Commit the brief, push the branch, and open a **draft PR** titled `Tests + contract for <feature> (Codex)` whose body links the brief.
4. Add the label **`codex:tests`** to the PR (`gh api repos/<owner>/<repo>/issues/<n>/labels -f 'labels[]=codex:tests'`; the watcher creates the label if it's missing, so create it yourself first if the call fails). That is the whole request: the watcher finds the brief on the branch, runs Codex, commits and pushes to this branch, comments the result, and swaps the label for `codex:done` or `codex:failed`.
5. Record the PR number and branch under `Tests PR:` in `ORCHESTRATION.md`.

## Stage T2: wait for Codex

Don't poll inside a turn. In a cloud session, subscribe to the PR's activity and end the turn; the watcher's push and comment wake you. Locally, check the PR's labels with `gh api` at most every 2 minutes.
- `codex:done`: go to Stage T3.
- `codex:failed`: read the watcher's comment, and show it to Thomas. Don't retry more than once.
- Still `codex:tests` after 45 minutes: tell Thomas what it's waiting on (the watcher probably isn't running) and stop.

## Stage T3: review the tests PR

Start **one `code-reviewer` sub-agent** with `axis: Tests` (subagent type `skibidi:code-reviewer`). Its prompt contains only: the repo path, the tests PR's base SHA as the fixed point (check out the PR head first), a line `Spec: <issue URL, #number or spec path>`, `CODEX-TESTS.md`, and `CODEX-NOTES.md` if Codex wrote one.

Then, from its report:
- **Contract or test bugs** (a test asserts something the spec doesn't say, misses a Done-when name, passes already, fails for the wrong reason, or touches a file outside the boundary): append them to `.scratch/<feature>/CODEX-TESTS.md` under a `## Round <n> fixes` heading (each with its location and fix), commit and push that to the branch, put the `codex:tests` label back on the PR, and go back to Stage T2. At most **2** rounds; after that, show Thomas what is still disputed.
- **Spec ambiguities** from `CODEX-NOTES.md` or the reviewer: show them to Thomas. These are his calls, not Codex's or Claude's.
- **Clean:** write the review into the run's review report file (as `batch-implement` describes, under a `Tests PR` heading), mark the PR ready for review, and ask Thomas to merge it, or merge it yourself only if he says so in this session.

Never edit Codex's tests yourself to make them pass review. A test Claude thinks is wrong goes back to Codex by a new round in the brief, or to Thomas.

## Stage T4: hand back

Once the tests PR is merged: pull the base, run the test command once, and check that the contract tests pass and the other new tests fail. Record the merge SHA in `ORCHESTRATION.md` as the batch start SHA, then return to `batch-implement` (or tell Thomas the next command, `/build-flow run <feature>`).
