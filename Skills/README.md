# User skills

A copy of the skills in `~/.claude/skills`, taken on 2026-12-04 (`pr`, `retro` and `writing-for-agents` added on 2026-12-11). They are **not** part of the `skibidi` plugin, so installing the plugin does not load them.

## Where they come from

- `build-flow`, `wayfinder`, `explain-code`, `grilling`, `domain-modeling`, `to-spec`, `to-tickets`, `implement`, `tdd`, `code-review`, `codebase-design`, `prototype` and `research` are not here: they live only in the `skibidi` plugin (`Plugins/skibidi/skills/`). `wayfinder` moved there on 2026-12-22 so cloud sessions get it with the plugin, and the rest on 2026-12-25. The skills left here that call them use the `skibidi:` names, so they need the plugin.
- `setup-matt-pocock-skills` is the original behind the plugin's `setup-thomas`, which writes the same `docs/agents/` files and adds CI, `CODEBASE.md`, `CONTEXT.md` and standards. Use `setup-thomas` for new repos.
- The rest: from [mattpocock/skills](https://github.com/mattpocock/skills), MIT license (see `LICENSE-mattpocock`). Some are unchanged and some are edited, mostly to let Claude invoke them itself (`disable-model-invocation: false`).

## Install on a new machine

From the repo root:

```sh
mkdir -p ~/.claude/skills
for d in Skills/*/; do
  name=$(basename "$d")
  if [ -e ~/.claude/skills/"$name" ]; then echo "skipped $name (already there)"; else cp -R "${d%/}" ~/.claude/skills/"$name"; fi
done
```
