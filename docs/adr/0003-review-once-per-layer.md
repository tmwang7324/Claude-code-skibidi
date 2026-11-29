# 3. Code review runs once per layer, on two parallel axes

Date: 2026-11-29 · Status: accepted

## Decision
- After each layer, the orchestrator starts two `code-reviewer` sub-agents in parallel, one with `axis: Standards` and one with `axis: Spec`. Both cover the layer's fixed point to `HEAD`. A sub-agent can't start sub-agents, so the orchestrator starts both.
- **Spec findings are fixed automatically**, but only in files that layer's tickets own, and only if the full suite passes afterwards. Anything else goes to the user.
- **Standards findings wait for the user**, who chooses fix or leave with a one-line reason.
- Every choice is recorded in `ORCHESTRATION.md`'s review log and passed to the final explainer. A "leave" tagged `rule` is added to the standards file, so later reviews stop flagging it.
- Per-ticket checks are mechanical only: build and tests. There is no LLM review per ticket.
- Each finding is a full record: ID, axis, severity, location, what, why (a spec citation or the standard broken), and a fix.

## Consequences
Reviews cost one pair per layer instead of one per ticket, and mistakes are caught before the next layer builds on them. A reviewer can misread the spec, which is why automatic fixes stay inside the layer's own files.
