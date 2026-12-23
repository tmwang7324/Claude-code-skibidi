# Changelog: skibidi

Versions follow `plugin.json`. Each release is tagged `skibidi--v<version>` (see "Versioning and releases" in the repo README).

## 0.5.0 (2026-12-23)

- `/build-flow loop`: an unattended build where the same two reviewers confirm the fixes, up to 3 rounds per layer (ADR 0009; 2636e4c, merged without a bump).
- Read-first hook: build-flow sub-agents, `wayfinder` and `grill-with-docs` must read `CONTEXT.md` and `CODEBASE.md` first, and reviewers must fetch the spec ticket (ADR 0008; 57309a4, merged without a bump). Needs `python3`.
- On the Standards axis, spec decisions win over standards (57309a4).
- `ORCHESTRATION.md` records the plugin version and commit in a `Plugin:` line, set at B1.
- The marketplace entry no longer repeats the version; `plugin.json` is the only source (ADR 0007).

## 0.4.0 (2026-12-22, 434c547)

- `setup-thomas` skill: sets up a repo's CI, issue tracker docs, `CODEBASE.md`, `CONTEXT.md` and standards.

## 0.3.0 (2026-12-22, d244498)

- `wayfinder` ships with the plugin.
- Reviews read `CODEBASE.md`; the Spec axis also reads `CONTEXT.md` (8e727b8, merged after 0.2.1 without a bump).
- Grilling asks one question at a time (accdc02, also merged without a bump).

## 0.2.1 (2026-12-12, 678cf80)

- `explain-code` reads the build's docs and runs in a background agent.
- The Spec review adds a test trace.

## 0.2.0 (2026-12-09, 24057c5)

- Codex tests-first handoff (`codex-tests` skill, `Tests by: codex`) and Codex adversarial review on the batch PR.
- `review-council` agent settles the three reviews per layer (ADR 0006).

## 0.1.2 (2026-12-04, 897685f)

- Every code review is saved to a report file with line numbers.

## 0.1.1 (2026-11-30, c887869)

- Go straight from a passing build to the review without asking.

## 0.1.0 (2026-11-29, 34a53f4)

- First release: `build-flow` packaged as a plugin, plus `batch-implement` and the `implementer` and `code-reviewer` agents.
