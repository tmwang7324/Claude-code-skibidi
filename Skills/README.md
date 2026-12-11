# User skills

A copy of the skills in `~/.claude/skills`, taken on 2026-12-04 (`pr`, `retro` and `writing-for-agents` added on 2026-12-11). They are **not** part of the `skibidi` plugin, so installing the plugin does not load them.

## Where they come from

- `explain-code`: my own, adapted from Geoffrey Litt's `explain-diff`.
- `build-flow`: my older standalone version. The newer one is in `Plugins/skibidi/skills/build-flow/`, so skip this one if the plugin is installed.
- The rest: from [mattpocock/skills](https://github.com/mattpocock/skills), MIT license (see `LICENSE-mattpocock`). Some are unchanged and some are edited, mostly to let Claude invoke them itself (`disable-model-invocation: false`).

## Install on a new machine

From the repo root:

```sh
mkdir -p ~/.claude/skills
for d in Skills/*/; do
  name=$(basename "$d")
  [ "$name" = build-flow ] && continue
  if [ -e ~/.claude/skills/"$name" ]; then echo "skipped $name (already there)"; else cp -R "${d%/}" ~/.claude/skills/"$name"; fi
done
```
