# Glossary

- **Batch**: one run of `batch-implement` over one spec's tickets.
- **Layer**: the tickets whose blockers are all in earlier layers. They run in parallel.
- **Fixed point**: the SHA a review compares against: a ticket's start in `implement` mode, a layer's start in a batch.
- **Contract ticket**: a small ticket, in an earlier layer, that builds the shared files (types, protocols, registration, shared test helpers) that later tickets only use.
- **Context pack**: the part of a ticket that says what to read first, which files it owns, the contract it meets, its seams, and when it's done.
- **Owned files**: the files a ticket may create or change. Everything else is out of bounds.
- **Orchestrator**: the main session in `batch-implement`. It starts sub-agents, merges, reviews, and curates. It never writes feature code.
- **Curator**: whoever may write `CODEBASE.md` in a mode: the orchestrator in a batch, the main session in `implement`.
- **CODEBASE.md**: the repo map of where things are and how to run them. Not the vault's `memory.md`.
- **ORCHESTRATION.md**: one per spec, in `.scratch/<feature>/`. It holds the graph, layers, SHAs and review log.
- **Review log**: the record of each Standards finding's fix-or-leave choice and its reason.
- **Rule**: a "leave" choice the user tags as standing. It's added to the standards file so reviews stop flagging it.
- **Axis**: one half of a code review: Standards (quality, security, practice) or Spec (does it do what the spec says).
