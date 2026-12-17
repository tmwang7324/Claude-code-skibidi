# Changelog: skibidi

Versions follow `plugin.json`. Each release is tagged `skibidi--v<version>` (see "Versioning and releases" in the repo README).

## 0.3.0 (2026-12-17)

- `ORCHESTRATION.md` records the run: a `Plugin:` line (plugin version and commit) and a `Variant:` line (review mode, pauses, Codex), set at B1, so a retro can tell which flow a run used.
- Reviews read `CODEBASE.md`; the Spec axis also reads `CONTEXT.md` (8e727b8, merged after 0.2.1 without a version bump).
- Grilling asks one question at a time (accdc02, also merged without a bump).
- The marketplace entry no longer repeats the version; `plugin.json` is the only source.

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
