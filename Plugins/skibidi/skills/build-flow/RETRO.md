# Stage 7: retro

One retro per `run` or `loop` build. It asks what to change in the **workflow and the repo's setup** so the next build goes better. The review report already covers the code. Categories adapted from Matt Pocock's `retro` skill (MIT).

**You write it, in this session.** You saw the retries, interruptions and surprises that no record holds. **Propose only:** change no skill, standards file, hook or setting, and open no ticket. The user picks what to do.

## 1. Read the records

Read each of these again, even if you remember it, because a long build's early context may have been summarized:
- `.scratch/<feature>/ORCHESTRATION.md`: settings, layers, review log
- the review report, including **Other issues found in the run**
- `git log --stat <batch start SHA>..HEAD`, and `git reflog` for resets, reverts and a detached HEAD
- the two newest earlier retros in the save folder (step 4), if there are any

## 2. Fill the numbers

The same rows every time, so runs can be compared. Write `not recorded` for what you can't source; never estimate.

| | |
|---|---|
| Plugin, mode | skibidi <version>, `run` or `loop` |
| Settings | Pauses, Tests by, Codex review |
| Layers, tickets, commits | |
| Tests at the end | passed / total |
| Implementer retries and blocked tickets | |
| Findings per axis | must-fix / should-fix / nit |
| Findings fixed, left, rejected | |
| Rounds per layer (`loop`) or fixes made after the council (`run`) | |
| Fixes that broke something | what caught them |
| Times the user was asked, and waits on something outside the session | |
| Sub-agents and tokens | only as the harness reported them |

## 3. Find what to change

Go through every category and note what this run showed:
- **Finding things:** what took long to find, and would a line in `CODEBASE.md` or a ticket's context pack have fixed it?
- **Automated checks:** which mistakes could a test, linter, hook or CI job have caught? A repo whose CI doesn't run its tests is a finding.
- **Reviews:** what did they catch, what did they miss, and which findings were noise?
- **Spec and tickets:** which problem started there (a gap, a contradiction, two tickets owning one file)?
- **Instructions:** which skibidi step was skipped, unclear, or changed nothing?
- **Cost and waiting:** what was slow or expensive for what it gave?
- **Access:** what was missing (a tool, a host, a login)?

Keep a finding only if you can point to its evidence: a commit, a `path:line`, a review finding ID, a log line, or something you saw happen in this session (say so). A cause you are guessing at is labelled a guess. If a mistake is mechanical, propose a check, not a written rule: the rule is what already failed. If an earlier retro proposed the same fix, say so and whether it was done.

## 4. Write the file

`YYYY-MM-DD-<feature>-<run or loop>-retro.md`, in the first of these that applies:
1. a folder the user named for retros, in this session or in a `CLAUDE.md`
2. `Projects/Personal Lab/Agentic Workflow Skibidi/Retros/`, when a checkout of the user's Obsidian vault is on this machine and has that folder
3. `retros/` at the repo root

About one page:

```markdown
---
author: claude
type: retro
date: YYYY-MM-DD
tags: [retro, build-flow, <run or loop>, <repo>]
---

# Retro: <feature> (`<run or loop>`)

**In short:** <two sentences: how it went, and the one thing to change>

## Numbers
<the table>

## What worked
<up to 3 bullets, each with its evidence: what to keep>

## What to change
| # | Finding | Evidence | Proposed fix | Where |
|---|---|---|---|---|
<most severe first; Where is `skibidi`, `repo` or `planning`>

## Top 3
<the three to do first, with why in one line each; fewer if fewer are worth doing>

## Not checked
<what this retro can't tell, including every `not recorded` that matters>
```

A clean run gets a short retro. Don't pad the table to look thorough. Redact secrets, names and personal text. Don't commit the file unless the user asks.

## 5. Tell the user

Give the file's path and the Top 3, one line each, and ask which to do, if any. If this is a cloud session, say that the file is lost with the container unless it is committed, and offer to commit it.

Done when the file exists, every row and every category was considered, and each finding has evidence.
