# 2. Tickets are end-to-end units; shared files go in a contract ticket

Date: 2026-11-29 · Status: accepted

## Decision
- A ticket is one unit built end to end. Everything that changes the same function or file set is one ticket, of roughly 150–400 lines including tests.
- Tickets that run at the same time own separate files.
- Shared files go into a small **contract ticket** in an earlier layer. That covers types, protocols, package or route registration, and shared test helpers.
  - The contract ticket has a few tests checking that the pieces fit together.
  - Existing tests stay as they are and must keep passing.
- A later ticket that needs a shared change stops and reports. The orchestrator makes the change once.
- Every ticket carries a **context pack**: read first, owns, contract, seams, done when (test names plus the test command).
- Test seams are confirmed once, at spec time, and carried into each ticket. A sub-agent that finds a seam unworkable stops rather than inventing one.

## Consequences
Clean merges and fewer human pauses. Costs one small extra ticket, and a short wait before parallel work starts, whenever a layer shares code.
