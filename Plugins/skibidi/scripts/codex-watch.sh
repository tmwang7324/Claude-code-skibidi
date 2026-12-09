#!/usr/bin/env bash
# codex-watch.sh: run on Thomas's own computer. Polls GitHub for PRs that the Opus
# orchestrator (in a cloud session) labeled for Codex, runs the local `codex` CLI on
# them, and reports back on the PR. Needs: gh (logged in), codex (logged in with
# the ChatGPT plan), git, jq.
#
# Labels (set by the orchestrator, see the codex-tests and batch-implement skills):
#   codex:tests   write the contract + failing tests from .scratch/<feature>/CODEX-TESTS.md,
#                 commit and push to the PR's branch.
#   codex:review  adversarial review of the PR against its base. The focus is the body of
#                 the PR's latest comment that starts with "/codex-review".
# On success the label becomes codex:done; on failure codex:failed, with a comment.
#
# Usage: codex-watch.sh <owner/repo> [--once]
#   env: CODEX_TESTS_MODEL (default gpt-6.1-sol), CODEX_REVIEW_MODEL (default gpt-6.1-terra),
#        POLL_SECONDS (default 60), WORK_DIR (default ~/.codex-watch)
set -euo pipefail

REPO="${1:?usage: codex-watch.sh <owner/repo> [--once]}"
ONCE="${2:-}"
TESTS_MODEL="${CODEX_TESTS_MODEL:-gpt-6.1-sol}"
REVIEW_MODEL="${CODEX_REVIEW_MODEL:-gpt-6.1-terra}"
POLL="${POLL_SECONDS:-60}"
WORK="${WORK_DIR:-$HOME/.codex-watch}"
CLONE="$WORK/$(echo "$REPO" | tr / _)"
mkdir -p "$WORK"

for tool in gh codex git jq; do
  command -v "$tool" >/dev/null || { echo "missing: $tool" >&2; exit 1; }
done

[ -d "$CLONE/.git" ] || gh repo clone "$REPO" "$CLONE" -- --quiet
log() { echo "[$(date +%H:%M:%S)] $*"; }

relabel() { # <pr> <from> <to>
  gh pr edit "$1" -R "$REPO" --remove-label "$2" --add-label "$3" >/dev/null
}
say() { # <pr> <body>
  gh pr comment "$1" -R "$REPO" --body "$2" >/dev/null
}

# Worktree on the PR's head branch, up to date.
prep() { # <pr> -> prints worktree path; sets BRANCH, BASE
  local pr="$1" info
  info=$(gh pr view "$pr" -R "$REPO" --json headRefName,baseRefName)
  BRANCH=$(jq -r .headRefName <<<"$info"); BASE=$(jq -r .baseRefName <<<"$info")
  git -C "$CLONE" fetch -q origin "$BRANCH" "$BASE"
  local wt="$WORK/wt-$pr"
  git -C "$CLONE" worktree remove --force "$wt" 2>/dev/null || true
  git -C "$CLONE" worktree add -q -B "$BRANCH" "$wt" "origin/$BRANCH"
  echo "$wt"
}

do_tests() { # <pr>
  local pr="$1" wt brief out
  wt=$(prep "$pr")
  brief=$(ls "$wt"/.scratch/*/CODEX-TESTS.md 2>/dev/null | head -1 || true)
  if [ -z "$brief" ]; then say "$pr" "codex-watch: no .scratch/*/CODEX-TESTS.md on branch \`$BRANCH\`."; relabel "$pr" codex:tests codex:failed; return; fi
  out="$WORK/pr$pr-tests.txt"
  log "PR #$pr: writing tests with $TESTS_MODEL"
  if codex exec -m "$TESTS_MODEL" -s workspace-write -C "$wt" -o "$out" \
      "Implement the brief in ${brief#$wt/} exactly as written. Change only the files it allows. Follow AGENTS.md. Run the tests it lists and say what passed and failed. Do not commit; the caller commits." </dev/null; then
    git -C "$wt" add -A
    if git -C "$wt" diff --cached --quiet; then
      say "$pr" "codex-watch: Codex finished but changed nothing. Its message:"$'\n\n'"$(cat "$out")"
      relabel "$pr" codex:tests codex:failed; return
    fi
    git -C "$wt" commit -q -m "Contract and failing tests from Codex ($TESTS_MODEL)"
    git -C "$wt" push -q origin "HEAD:$BRANCH"
    say "$pr" "## Codex tests done ($TESTS_MODEL)"$'\n\n'"$(cat "$out")"
    relabel "$pr" codex:tests codex:done
  else
    say "$pr" "codex-watch: \`codex exec\` failed for the tests task. See the log on the machine running codex-watch."
    relabel "$pr" codex:tests codex:failed
  fi
}

do_review() { # <pr>
  local pr="$1" wt focus out
  wt=$(prep "$pr")
  focus=$(gh api "repos/$REPO/issues/$pr/comments" --paginate \
    --jq '[.[] | select(.body | startswith("/codex-review"))] | last | .body // ""')
  focus="${focus#/codex-review}"
  out="$WORK/pr$pr-review.txt"
  log "PR #$pr: adversarial review with $REVIEW_MODEL"
  if (cd "$wt" && codex exec review -m "$REVIEW_MODEL" --base "origin/$BASE" -o "$out" \
      "Review adversarially, as the Code Review Rules in AGENTS.md describe. Number findings X1, X2... Each finding gives file:line-range, what can go wrong, why, impact and a concrete fix. Report nothing if the change looks safe. Focus: ${focus:-none given}" </dev/null); then
    say "$pr" "## Codex adversarial review ($REVIEW_MODEL)"$'\n\n'"$(cat "$out")"
    relabel "$pr" codex:review codex:done
  else
    say "$pr" "codex-watch: \`codex exec review\` failed. See the log on the machine running codex-watch."
    relabel "$pr" codex:review codex:failed
  fi
}

# Make sure the labels exist (no-op if they do).
for l in codex:tests codex:review codex:done codex:failed; do
  gh label create "$l" -R "$REPO" >/dev/null 2>&1 || true
done

log "watching $REPO (tests: $TESTS_MODEL, review: $REVIEW_MODEL)"
while true; do
  for pr in $(gh pr list -R "$REPO" --label codex:tests --json number --jq '.[].number'); do do_tests "$pr"; done
  for pr in $(gh pr list -R "$REPO" --label codex:review --json number --jq '.[].number'); do do_review "$pr"; done
  [ "$ONCE" = "--once" ] && break
  sleep "$POLL"
done
