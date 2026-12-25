---
name: code-review
description: "Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Standards (does the code follow this repo's documented coding standards?) and Spec (does the code match what the originating issue/spec asked for?). Runs both reviews in parallel sub-agents and reports them side by side. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to \"review since X\"."
disable-model-invocation: false
---

Two-axis review of the diff between `HEAD` and a fixed point the user supplies:

- **Standards**: does the code conform to this repo's documented coding standards?
- **Spec**: does the code faithfully implement the originating issue / spec?

Both axes run as **parallel sub-agents** so they don't pollute each other's context, then this skill aggregates their findings.

The issue tracker should have been provided to you. If `docs/agents/issue-tracker.md` is missing, tell the user to run `/skibidi:setup-thomas`.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

Capture the diff command once: `git diff <fixed-point>...HEAD` (three-dot, so the comparison is against the merge-base). Also note the list of commits via `git log <fixed-point>..HEAD --oneline`.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff is non-empty. A bad ref or empty diff should fail here, not inside two parallel sub-agents.

Read `CODEBASE.md` at the repo root if there is one (or use the sections your caller passed): its module → path map, test command and test helpers tell both sub-agents where to look, so they don't search for them. Note `CONTEXT.md` too if it exists, for the Spec sub-agent.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. Issue references in the commit messages (`#123`, `Closes #45`, GitLab `!67`, etc.), fetched via the workflow in `docs/agents/issue-tracker.md`.
2. A path the user passed as an argument.
3. A spec file under `docs/`, `specs/`, or `.scratch/` matching the branch name or feature.
4. If nothing is found, ask the user where the spec is. If they say there isn't one, the **Spec** sub-agent will skip and report "no spec available".

### 3. Identify the standards sources

Anything in the repo that documents how code should be written, such as `CODING_STANDARDS.md` or `CONTRIBUTING.md`.

On top of whatever the repo documents, the Standards axis always carries the **smell baseline** below: a fixed set of Fowler code smells (_Refactoring_, ch.3) that applies even when a repo documents nothing. Two rules bind it:

- **The repo overrides.** A documented repo standard always wins; where it endorses something the baseline would flag, suppress the smell.
- **Always a judgement call.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation. Like any standard here, skip anything tooling already enforces.

Each smell reads *what it is* → *how to fix*; match it against the diff:

- **Mysterious Name**: a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code**: the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps**: the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession**: a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches**: the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery**: one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change**: one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality**: abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest**: a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

### 4. Spawn both sub-agents in parallel

**Standards sub-agent prompt** should include:

- The path or issue reference of the spec, if there is one, to read before reviewing. The spec's decisions win over a standard, so a fix that would undo one is not a finding.
- The full diff command and commit list.
- The `CODEBASE.md` sections for the touched modules, if there is one.
- The list of standards-source files you found in step 3, **plus the smell baseline from step 3** pasted in full (the sub-agent has no other access to it).
- The brief: "Report, per file/hunk where relevant, (a) every place the diff violates a documented standard: cite the standard (file + the rule); and (b) any baseline smell you spot: name it and quote the hunk. Distinguish hard violations from judgement calls: documented-standard breaches can be hard, but baseline smells are always judgement calls, and a documented repo standard overrides the baseline. Skip anything tooling enforces. Give each finding a Location with exact line numbers (`path:start-end`), read from the file at `HEAD`. Under 400 words."

**Spec sub-agent prompt** should include:

- The diff command and commit list.
- The path or fetched contents of the spec.
- The `CONTEXT.md` path, if there is one: the project's domain terms, which the spec is written in. Read requirements in those terms, and flag code that uses a term differently from its definition.
- The `CODEBASE.md` test command and test locations, for the test trace.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep); (c) requirements that look implemented but where the implementation looks wrong. Quote the spec line for each finding. Give each finding a Location with exact line numbers (`path:start-end`), read from the file at `HEAD`. Then a **test trace**: a table with one row per requirement the diff implements, giving the test or tests that directly drive it (written red against that behaviour and asserting what the requirement says, not helpers or fixtures) as `path:line` plus the test name, and the code that test drives as `path:start-end`. A requirement with no driving test is a finding (d). Under 400 words, not counting the table."

If the spec is missing, skip the Spec sub-agent and note this in the final report.

### 5. Aggregate

Present the two reports under `## Standards` and `## Spec` headings, verbatim or lightly cleaned. Do **not** merge or rerank findings, because the two axes are deliberately separate (see _Why two axes_).

End with a one-line summary: total findings per axis, and the worst issue _within each axis_ (if any). Don't pick a single winner across axes: that's the reranking the separation exists to prevent.

### 6. Write the report file

Every review ends in a Markdown file at the repo root: `code review/YYYY-MM-DD-<short-slug>.md`. Write it without being asked. If this run already has a report, update it instead of starting another.

It is self-contained, so someone who never saw the chat can act on it:

- the fixed point, commits and spec reviewed
- both reports and the one-line summary, with the Spec report's test trace table
- the status of each finding (open, fixed with its commit, or left with the reason), updated whenever that changes
- every **Location** bullet gives line numbers as well as the file (`path:line` or `path:start-end`, for each file named). Never a bare file, a function name alone or `~`. Say which commit the numbers are from; if a sub-agent left them out, read the file at that commit and add them
- **Other issues found in the run:** everything else that went wrong, looked wrong or stayed unchecked, such as failing or skipped tests, tool or setup problems, work outside a ticket's files, stale docs and unverified assumptions. Write "None" if there were none.

Redact secrets, names and personal text that a report quotes. Don't commit the file unless the user asks. Give the user its path.

**Exception:** a sub-agent asked to run one axis, or told not to edit files, writes nothing. It returns its report, with any other issues it noticed, and its caller writes the file.

## Why two axes

A change can pass one axis and fail the other:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the issue asked but breaks the project's conventions → **Spec pass, Standards fail.**

Reporting them separately stops one axis from masking the other.

---

By [Matt Pocock](https://github.com/mattpocock/skills), MIT license (see `LICENSE-mattpocock`). Changed here: it reads `CODEBASE.md` and `CONTEXT.md`, reports line numbers, adds a test trace to the Spec axis, and lets the spec win over a standard. References to other skills use this plugin's names.
