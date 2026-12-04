# claude-code-skibidi

Personal Claude Code plugins, published as the `tmwang-tools` marketplace.

| Plugin | What it adds |
|---|---|
| `skibidi` | `/skibidi:build-flow` (idea → grill → spec → tickets → build → explain) and `/skibidi:batch-implement` (orchestrated Sonnet sub-agents, layer by layer, one Standards + Spec review per layer), plus the `implementer` and `code-reviewer` agents |
| `hook-activity-monitor` | Hook counters, deletion previews, and project memory saved to the vault |

## Install on a new machine

In Claude Code:

```
/plugin marketplace add tmwang7324/claude-code-skibidi
/plugin install skibidi@tmwang-tools
/plugin install hook-activity-monitor@tmwang-tools
```

To pull later changes: `/plugin marketplace update tmwang-tools`.

**Also needed:** `skibidi` calls Matt Pocock's skills (`grilling`, `domain-modeling`, `to-spec`, `to-tickets`, `implement`, `tdd`, `code-review`, `prototype`) and `explain-code`. Those aren't part of the plugin; copies are in `Skills/` (see `Skills/README.md`).

If an older standalone copy exists at `~/.claude/skills/build-flow`, remove it so `/build-flow` and `/skibidi:build-flow` don't both show up.

## Layout

- `.claude-plugin/marketplace.json`: the marketplace catalog
- `Plugins/skibidi/`: skills (`skills/`), agents (`agents/`), manifest (`.claude-plugin/plugin.json`)
- `Mods/hook-activity-monitor/`: the mod plugin
- `Skills/`: a copy of my user skills from `~/.claude/skills`, not part of any plugin
- `docs/adr/`, `CONTEXT.md`: decisions and glossary for the build workflow
