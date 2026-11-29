# hook-activity-monitor

A Claude Code mod with these parts:

- **Hook counters.** A line above the prompt (and `/hook-monitor`) counts the
  checks run before each Edit/Write (Pre) and at each Stop (Finish), and whether
  anything blocked or asked for attention. It only observes: your settings hooks
  run as before. A hook that crashes without blocking still counts as OK.
- **Details.** Click the line (or run `/hook-monitor`), then select a check. An
  edit check shows the file, whether it was read first, and what the hook said.
  A Stop check shows the start of the reply and the tool calls made before it,
  with failed ones and their error. It shows what was run, not whether the reply
  is right. Secrets matching known patterns are redacted before storing.
- **Moving bar.** While Claude is working, an orange block bounces beside the
  line. No bar during a turn means the mod is not working. `spinner` turns it off.
- **Deletion preview.** When an `rm`, `unlink`, `rmdir` or `git rm` command
  already needs permission, it first lists what would be deleted.
- **Project memory.** After a turn, an isolated, tool-less model call decides
  whether the exchange is worth keeping. Each kept point is one list item in
  `Projects/<project>/Ideas/memory.md` in the vault. A `memory.md` without
  `author: claude` (or `codex`) in its frontmatter is yours and is left alone.
  The mod never commits or pushes anything.

The project is the vault folder whose name matches the repository, or else the
folder you opened (such as a VS Code project). Case, punctuation and an ending
like `-ios` or `-web` are ignored: `lab-hub-ios` matches `Lab Hub`. With no match
nothing is saved. For other names set the `projectAliases` option, for example
`Indexer-Project=Blockchain Indexer Research`.

Turn parts off with the `memory` and `deletionPreview` options, or all of it with
`claude plugin disable hook-activity-monitor@personal-hook-monitor`.

Tests: `npm test`.
