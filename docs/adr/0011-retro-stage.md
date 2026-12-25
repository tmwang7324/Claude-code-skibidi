# 11. `run` and `loop` end with a retro

Date: 2026-12-25 · Status: accepted

## Context
Four retros written by hand (Dec 10 to 17) led to the review loop, the read-first gate, plugin versions and the checkout block. They were written only when someone remembered, and each measured different things, so `run` and `loop` can't be compared. The `retro` skill can only be started by the user and isn't in the plugin.

## Decision
- Stage 7 of `build-flow` writes one retro per `run` or `loop` build, from `RETRO.md`, with a fixed table of numbers.
- **The orchestrator writes it, not a new agent:** much of what goes wrong is never written down.
- **It only proposes.** A workflow that edits itself after each run would change with nobody checking.
- `implement` has no retro: one ticket shows too little.

## Consequences
The writer judges its own work, so each finding needs evidence and unknown numbers say `not recorded`. Each build costs a little more.
