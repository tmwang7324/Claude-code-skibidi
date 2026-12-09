# AGENTS.md sections for Codex

Copy these two sections into the target repo's root `AGENTS.md` (create it if it's missing; keep anything already there). Replace `<test command>` with the one in `CODEBASE.md`.

The review rules are adapted from the adversarial review prompt in [openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc) (Apache-2.0).

---

```markdown
## Tests

- Map of the repo, commands and test helpers: `CODEBASE.md`. Read it before searching.
- Run tests with: `<test command>`
- When a brief in `.scratch/<feature>/CODEX-TESTS.md` gives you work, change only the files it allows, and write anything you found ambiguous to `.scratch/<feature>/CODEX-NOTES.md`.

## Code Review Rules

### Stance

- Review adversarially: look for the strongest reasons this change should not ship yet. Do not give credit for intent, partial fixes or likely follow-up work. Happy-path-only behaviour is a real weakness.

### What to attack first

- Data loss, corruption, duplication and irreversible state changes.
- Retries, partial failure, idempotency gaps and rollback safety.
- Races, ordering assumptions, stale state and re-entrancy.
- Empty state, nil or null, timeouts and a degraded dependency.
- Trust boundaries, permissions and secrets.
- Version skew, schema drift and compatibility regressions.
- Missing observability that would hide a failure.

### Bar

- Report only material findings you can defend from the code. No style or naming feedback.
- Each finding gives the file and line range, what can go wrong, why this path is vulnerable, the likely impact, and a concrete fix.
- If an inference is involved, say so. Prefer one strong finding over several weak ones. If the change looks safe, say so and report nothing.
```
