---
name: codex-tests
description: "Tests-first handoff to Codex for a build-flow feature: Codex (on Thomas's ChatGPT subscription, in Codex cloud) writes the contract layer and the failing tests for every ticket in one PR, and Claude reviews that PR before any code is built on top. Called by /build-flow run when ORCHESTRATION.md says Tests by: codex, or directly as /codex-tests <feature>. Also sets up the repo's AGENTS.md so Codex can do the adversarial review in batch-implement."
argument-hint: "<feature>"
disable-model-invocation: false
---

# Codex Tests

**Names:** this skill ships in the `skibidi` plugin, so it is `/skibidi:codex-tests`. This file writes the plugin's names short.

Codex writes the tests and the contract; Claude checks them and then builds the code that makes them pass. A stronger model sets the target, and a different model family checks it, so a mistake has to get past two of them.

**Why GitHub and not the codex plugin:** this flow runs in cloud sessions, where the `codex` plugin and a ChatGPT login aren't available. Codex cloud is reached through GitHub instead: a PR, a branch and `@codex` comments, run by the Codex GitHub integration on Thomas's subscription. Claude never calls the OpenAI API here.

## Needs (check once, in Stage T0)

- The repo is connected to Codex cloud, with code review turned on for it in [Codex settings](https://chatgpt.com/settings/code-review). Only Thomas can do this. If a `@codex` comment gets no 👀 reaction within 5 minutes, say this is the likely cause and give that link.
- **Models.** A `@codex` comment can't name a model; Codex cloud uses the one picked in Thomas's Codex settings. His choice: **GPT-6.1 Sol** (`gpt-6.1-sol`) for cloud tasks (writing the tests) and **GPT-6.1 Terra** (`gpt-6.1-terra`) for GitHub code review. On the first run, check the model shown on the Codex task and the review, and record it in `ORCHESTRATION.md` under `Codex models:`. If it isn't the chosen one, tell Thomas to change it in Codex settings; don't work around it.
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
4. Post one PR comment:
   ```
   @codex Implement the brief in .scratch/<feature>/CODEX-TESTS.md on this branch. Write the contract and the failing tests exactly as it says, and push your commits to this PR's branch.
   ```
5. Record the PR number and branch under `Tests PR:` in `ORCHESTRATION.md`.

**If Codex doesn't push to the branch** (some setups open a new PR instead, and this path is not yet proven), take the PR it opens as the tests PR and record that number. If it does nothing, tell Thomas in one line to start the task himself from Codex web: repo, branch `codex/<feature>-tests`, prompt "Implement .scratch/<feature>/CODEX-TESTS.md".

## Stage T2: wait for Codex

Don't poll inside a turn. In a cloud session, subscribe to the PR's activity and end the turn; Codex's push wakes you. Locally, check the PR with `gh api` at most every 2 minutes. After 45 minutes with no push, tell Thomas what it's waiting on and stop.

## Stage T3: review the tests PR

Start **one `code-reviewer` sub-agent** with `axis: Tests` (subagent type `skibidi:code-reviewer`). Its prompt contains only: the repo path, the tests PR's base SHA as the fixed point (check out the PR head first), the spec reference, `CODEX-TESTS.md`, and `CODEX-NOTES.md` if Codex wrote one.

Then, from its report:
- **Contract or test bugs** (a test asserts something the spec doesn't say, misses a Done-when name, passes already, fails for the wrong reason, or touches a file outside the boundary): post them as **one** PR comment that starts `@codex`, listing each finding with its location and fix, and go back to Stage T2. At most **2** rounds; after that, show Thomas what is still disputed.
- **Spec ambiguities** from `CODEX-NOTES.md` or the reviewer: show them to Thomas. These are his calls, not Codex's or Claude's.
- **Clean:** write the review into the run's review report file (as `batch-implement` describes, under a `Tests PR` heading), mark the PR ready for review, and ask Thomas to merge it, or merge it yourself only if he says so in this session.

Never edit Codex's tests yourself to make them pass review. A test Claude thinks is wrong goes back to Codex, or to Thomas.

## Stage T4: hand back

Once the tests PR is merged: pull the base, run the test command once, and check that the contract tests pass and the other new tests fail. Record the merge SHA in `ORCHESTRATION.md` as the batch start SHA, then return to `batch-implement` (or tell Thomas the next command, `/build-flow run <feature>`).
