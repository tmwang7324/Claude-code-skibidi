# 1. Orchestrated batch building sits beside single-ticket building

Date: 2026-11-29 · Status: accepted

## Context
Building one ticket per fresh context, with a human seam check and a full code review per ticket, works for small changes but costs too many tokens and pauses on large ones. The lab-hub-ios Moment resolver was split into six thin tickets that all edited one function, so they ran in a chain and paid review overhead six times.

## Decision
- `/build-flow implement <ticket>` stays for specs with 1–2 tickets.
- A new `batch-implement` skill (reached by `/build-flow run <feature>`, or called directly) builds specs with 3+ tickets. It orchestrates Sonnet `implementer` sub-agents layer by layer through the ticket graph.
- Each sub-agent works in its own git worktree, and the orchestrator merges the worktrees in ticket order.
- Each spec gets one `.scratch/<feature>/ORCHESTRATION.md` holding the graph, layers, owned files, SHAs and review log. The tracker stays the source of truth for whether a ticket is done.

## Consequences
Small changes keep their low overhead. Large changes run in parallel and can resume from `ORCHESTRATION.md`. Tickets in the same layer must own separate files, or the merges conflict.
