# Review loop

Replaces Stage B3 when `ORCHESTRATION.md` says `Review: loop`. Two reviewers, no Codex, no council: findings go back to the implementers, and the **same reviewers** confirm the fixes, until both axes are CLEAN. You make every fix-or-leave call yourself and pause for nothing except the stops listed at the end.

**CLEAN** (one axis): no open must-fix or should-fix finding. Open nits you chose to leave, with a reason, don't block it.

**Same agent** means resumed with SendMessage under its agent id, so it keeps its context and a confirmation costs a few calls. Write each agent's id in `ORCHESTRATION.md` when you start it. If one can't be resumed, start a new one of the same type and give it the earlier report. Use new reviewers for each layer.

## Round 1

**1. Review.** Start two `code-reviewer` sub-agents in parallel, `axis: Standards` and `axis: Spec`, with the prompt Stage B3 describes.

**2. Check the branch.** After any sub-agent reports, run `git status -sb`: the batch branch must be checked out, with nothing changed that you didn't merge. A reviewer once left HEAD detached, and two commits nearly got lost.

**3. Decide.** For each finding, in this order:
- **Is it true at `HEAD`?** Open the location. If not: `reject`.
- **Would the fix undo a decision** in the spec, a ticket's acceptance criteria, an ADR, or a `rule` in the standards file? Then `leave`, and name the decision. Do this for every Standards fix **before** any fixing starts: in the run this flow comes from, two skipped checks cost a whole round of fixing and reverting.
- **Do two findings ask for opposite things?** The spec wins, then a `rule`, then the standard.
- Otherwise: must-fix and should-fix are `fix`. A nit is `fix` when it is cheap and stays in the layer's files, else `leave`.
- A finding only the user can settle (`ask`, a change to the spec's meaning, a security trade-off): take the option that is easiest to undo and list it under **Waiting on the user** in the review report.

Write the choices to the report file and the review log before fixing.

**4. Fix.** Send each `fix` to the implementer whose ticket owns the file; one that spans tickets goes to a single implementer. Send the finding, the decision and any limit you set. The implementer first brings its worktree up to date (`git merge --ff-only <batch branch>`), then fixes, runs the full suite and commits. Merge the branches in ticket order and run the full suite yourself. A fix that needs a file from an earlier layer is allowed if you approve it and log it; one that needs a later layer's file is `leave`.

## Rounds 2 and 3: confirm

Send both reviewers the new `HEAD`, the fix range, and the choice for every finding on their axis, including each `leave` and its reason. They report as "Confirmation round" in their agent definition says.

- **Both CLEAN:** the layer is done. Go to Stage B4.
- **Not clean:** decide and fix again as in round 1, then confirm again. When a new finding says a fix broke a spec decision, revert that fix.

**At most 3 rounds per layer.** After round 3:
- a must-fix is still open: stop the run and show the user
- only should-fix findings are open: list them under **Waiting on the user** and go on

Docs-only fixes after the last confirmation don't need another round; log them as `not re-reviewed (docs only)`.

## Stop and ask only when

- a must-fix is still open after round 3
- a ticket is blocked after its retry budget and you can't unblock it inside the spec
- the full suite fails after a merge and one fix attempt didn't help
- the next step would change something outside the repo, or can't be undone

## Review log

```markdown
### Layer 1 (<fixed point>..<HEAD>)
| ID | Choice | Reason | Confirmed |
|---|---|---|---|
| S1 | fixed <SHA> | <one line> | Standards r2 |
| S2 | leave | undoes spec decision D4 | Standards r2 |
| P1 | fixed <SHA>, reverted <SHA> | <what it broke> | Spec r3 |
Result: both axes CLEAN after round <n>.
```

## At the end

The hand-back leads with what the user has not seen: the **Waiting on the user** list, then every `leave` on a must-fix or should-fix, then the rounds each layer took. After any push, confirm with `git status -sb` that the branch isn't ahead of its remote before saying it is pushed.
