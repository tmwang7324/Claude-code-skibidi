#!/usr/bin/env bash
# Release checks for the plugins in .claude-plugin/marketplace.json.
# Usage: scripts/check-versions.sh [base-ref]   (default base: origin/main; CI passes the pre-push commit on main)
# Fails when:
#   - a marketplace entry sets "version" (plugin.json is the only source),
#   - a plugin's files (other than CHANGELOG.md) changed since base-ref but its version did not,
#   - a plugin's CHANGELOG.md has no "## <version>" heading.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
base="${1:-origin/main}"
market=.claude-plugin/marketplace.json
fail=0
err() { echo "FAIL: $*" >&2; fail=1; }

if jq -e '[.plugins[] | select(has("version"))] | length > 0' "$market" >/dev/null; then
  err "$market: remove \"version\" from entries $(jq -c '[.plugins[] | select(has("version")) | .name]' "$market"); set it in plugin.json only"
fi

base_sha=$(git merge-base "$base" HEAD 2>/dev/null || true)
[ -n "$base_sha" ] || echo "note: base $base not found, skipping bump check" >&2

while IFS=$'\t' read -r name src; do
  dir="${src#./}"
  manifest="$dir/.claude-plugin/plugin.json"
  [ -f "$manifest" ] || { err "$name: $manifest missing"; continue; }
  version=$(jq -r '.version // empty' "$manifest")
  [ -n "$version" ] || { err "$name: no version in $manifest"; continue; }

  if [ -f "$dir/CHANGELOG.md" ]; then
    grep -q "^## $version\b" "$dir/CHANGELOG.md" || err "$name: $dir/CHANGELOG.md has no '## $version' entry"
  else
    err "$name: $dir/CHANGELOG.md missing"
  fi

  if [ -n "$base_sha" ] && ! git diff --quiet "$base_sha" HEAD -- "$dir" ":(exclude)$dir/CHANGELOG.md"; then
    old=$(git show "$base_sha:$manifest" 2>/dev/null | jq -r '.version // empty' || true)
    if [ -n "$old" ] && [ "$old" = "$version" ]; then
      err "$name: files under $dir changed since $base but version is still $version; bump it in $manifest"
    fi
  fi
  echo "checked: $name $version"
done < <(jq -r '.plugins[] | select(.source | type == "string") | [.name, .source] | @tsv' "$market")

exit $fail
