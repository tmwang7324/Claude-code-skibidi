#!/usr/bin/env python3
"""Read-first gate (docs/adr/0008). One script for every event in hooks.json; it reads the event on stdin.

Who is gated:
  - this plugin's agents, always
  - every other sub-agent, once build-flow, batch-implement, codex-tests, wayfinder or grill-with-docs
    has started in the session
  - the main session, once wayfinder or grill-with-docs has started

A gated agent may only Read CONTEXT.md and CODEBASE.md (those that exist at the repo root) until it has read
both. `skibidi:code-reviewer` must also fetch the spec ticket named on the `Spec:` line of its prompt; starting
a reviewer without that line is denied.

`skibidi:code-reviewer` and `skibidi:review-council` are also denied git commands that move HEAD or change the
checkout (docs/adr/0010).

State is a set of empty flag files per session, so parallel agents never overwrite each other. Any error in
here lets the tool call through: a broken gate must not stop a session. Standard library only.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

DOCS = ("CONTEXT.md", "CODEBASE.md")
FLOWS = {"build-flow", "batch-implement", "codex-tests", "wayfinder", "grill-with-docs"}
GATES_MAIN = {"wayfinder", "grill-with-docs"}
REVIEWER = "skibidi:code-reviewer"
READ_ONLY = {REVIEWER, "skibidi:review-council"}  # they share the orchestrator's checkout (docs/adr/0010)
NO_READ_TOOL = {"web-fetch", "statusline-setup"}  # can't read the docs, or have no use for them
MAX_DENIALS = 5   # other plugins' agents may lack Read; after this many denials let them work
MAX_FETCHES = 3   # a ticket that can't be fetched must not lock the reviewer out
SPEC_LINE = re.compile(r"^[\s>*-]*\**Spec:?\**:?\s*(\S.*)$", re.I | re.M)
FETCH = re.compile(r"\b(gh|glab)\s+(issue\s+view|api)\b")

ARG = r"""(?:"[^"]*"|'[^']*'|[^\s"';&|]+)"""
# A git command that moves HEAD or changes the checkout, where a command can start: so not `grep "git checkout"`,
# and not `git merge-base`. It stops accidents, not a determined script.
MOVES_CHECKOUT = re.compile(
    rf"""(?:^|[;&|(`{{\n!]|\b(?:then|do|else|xargs|env|command|time|sudo)\s|\s-l?c\s+["'])\s*(?:\w+={ARG}\s+)*
        (?:\S*/)?(?:git(?:\s+-[Cc]\s+{ARG}|\s+--?[\w-]+(?:={ARG})?)*\s+
        (checkout|switch|reset|restore|stash|merge|rebase|pull|commit|cherry-pick|revert|am|clean|bisect)
        |gh\s+pr\s+(checkout))(?![\w-])""", re.X)


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()[:20]


class State:
    def __init__(self, session, agent):
        base = Path(os.environ.get("CLAUDE_PLUGIN_DATA") or Path(tempfile.gettempdir()) / f"skibidi-{os.getuid()}")
        self.root = base / "read-first"
        self.session = self.root / digest(session)
        self.agent = self.session / digest(agent or "main")

    def set(self, where, name):
        where.mkdir(parents=True, exist_ok=True)
        (where / name).touch()

    def bump(self, name):
        """Count one more of `name` for this agent and return the total."""
        self.set(self.agent, f"{name}.{time.time_ns()}.{os.getpid()}")
        return len(list(self.agent.glob(f"{name}.*")))

    def prune(self):
        for d in self.root.glob("*"):
            if time.time() - d.stat().st_mtime > 7 * 86400:
                shutil.rmtree(d, ignore_errors=True)


def git_root(path):
    """(worktree root, id shared by all worktrees of the repo) for a path, or None outside a repo."""
    p = Path(path)
    while not p.is_dir():
        if p == p.parent:
            return None
        p = p.parent
    out = subprocess.run(["git", "-C", str(p), "rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"],
                         capture_output=True, text=True, timeout=5)
    lines = out.stdout.splitlines()
    return (Path(lines[0]), digest(lines[1])) if out.returncode == 0 and len(lines) == 2 else None


def repo_for(event):
    """The repo a call works in: the path it names, else the working directory.

    The path matters when the session runs in a folder that holds several repos.
    """
    tool = event.get("tool_input") or {}
    cwd = event.get("cwd") or os.getcwd()
    paths = [str(tool[k]) for k in ("file_path", "path", "notebook_path") if tool.get(k)]
    paths += re.findall(r"(?:\bcd|\bgit\s+-C)\s+[\"']?([^\s\"';&|]+)", str(tool.get("command") or ""))
    for p in [*paths, cwd]:
        found = git_root(os.path.join(cwd, os.path.expanduser(p)))
        if found and any((found[0] / d).is_file() for d in DOCS):
            return found
    return None


def doc_read(event):
    """(repo id, doc name) when the call reads one of the docs from its start, uncut; else None."""
    tool = event.get("tool_input") or {}
    if event.get("tool_name") != "Read" or tool.get("limit") or (tool.get("offset") or 0) > 1:
        return None
    path = Path(event.get("cwd") or ".", str(tool.get("file_path") or ""))
    if path.name not in DOCS:
        return None
    found = git_root(path.parent)
    return (found[1], path.name) if found and found[0].resolve() == path.parent.resolve() else None


def spec_refs(text):
    """Issue numbers and .md paths in a spec reference."""
    urls = re.findall(r"/issues/(\d+)", text)
    return {f"n{n}" for n in urls + re.findall(r"#(\d+)", text)} | set(re.findall(r"[^\s`'\"()\[\]]+\.md\b", text))


def spec_fetch(event, refs):
    """True when the call fetches one of the spec references."""
    tool = event.get("tool_input") or {}
    if event.get("tool_name") == "Read":
        path = str(tool.get("file_path") or "")
        return any(not re.fullmatch(r"n\d+", r) and path.endswith(r.removeprefix("./")) for r in refs)
    command = str(tool.get("command") or "")
    if event.get("tool_name") != "Bash" or not FETCH.search(command):
        return False
    return any(re.search(rf"(issue\s+view\s+(\S*/)?#?|issues/){r[1:]}\b", command)
               for r in refs if re.fullmatch(r"n\d+", r))


def flow_name(name):
    return str(name or "").rsplit(":", 1)[-1].lstrip("/")


def answer(event, **fields):
    print(json.dumps({"hookSpecificOutput": {"hookEventName": event["hook_event_name"], **fields}}))


def deny(event, reason):
    answer(event, permissionDecision="deny", permissionDecisionReason=reason)


def start_flow(event, state, name):
    state.prune()
    state.set(state.session, "flow")
    if name in GATES_MAIN and not event.get("agent_id"):
        state.set(state.session, "gate-main")
        answer(event, additionalContext="Before anything else, Read CONTEXT.md and CODEBASE.md at the repo root, "
                                        "whichever exist, in full. Other tool calls are denied until then.")


def is_gated(event, state):
    agent = event.get("agent_type") or ""
    if not event.get("agent_id"):
        return (state.session / "gate-main").exists()
    if agent.startswith("skibidi:"):
        return True
    return agent not in NO_READ_TOOL and (state.session / "flow").exists()


def session_refs(state):
    return {p.read_text() for p in state.session.glob("spec-*")}


def check_reviewer_prompt(event, state):
    """Record the spec a reviewer is started with. Returns a reason to deny the start, or None."""
    line = SPEC_LINE.search(str(event["tool_input"].get("prompt") or ""))
    if line and re.match(r"none\b", line.group(1), re.I):
        return None
    refs = spec_refs(line.group(1)) if line else set()
    if not refs:
        return ("A code-reviewer needs the spec ticket. Add a line to its prompt: `Spec: <issue URL, #number or "
                "spec path>`, the ticket that holds the spec's decisions. If there is no spec, write `Spec: none`.")
    for r in refs:
        state.session.mkdir(parents=True, exist_ok=True)
        (state.session / f"spec-{digest(r)}").write_text(r)
    return None


def pre_tool(event, state):
    tool, name = event.get("tool_input") or {}, event.get("tool_name")
    if name == "Bash" and event.get("agent_type") in READ_ONLY:
        moved = MOVES_CHECKOUT.search(str(tool.get("command") or ""))
        if moved:
            return deny(event, f"Reviewers are read-only: `{moved.group(1) or moved.group(2)}` would change the checkout the "
                               "orchestrator is working in. To see another commit, use `git diff <a>..<b>`, `git show "
                               "<commit>` or `git show <commit>:<path>`.")
    if name in ("Agent", "Task") and tool.get("subagent_type") == REVIEWER:
        reason = check_reviewer_prompt(event, state)
        if reason:
            return deny(event, reason)
    if name == "Skill" and flow_name(tool.get("skill")) in FLOWS:
        return start_flow(event, state, flow_name(tool.get("skill")))
    if not is_gated(event, state) or doc_read(event):
        return None

    todo = []
    repo = repo_for(event)
    if repo:
        todo = [str(repo[0] / d) for d in DOCS
                if (repo[0] / d).is_file() and not (state.agent / f"read-{repo[1]}-{d}").exists()]
    refs = session_refs(state) if event.get("agent_type") == REVIEWER else set()
    need_spec = bool(refs) and not (state.agent / "read-spec").exists()
    if need_spec and spec_fetch(event, refs):
        if state.bump("fetch") >= MAX_FETCHES:
            state.set(state.agent, "read-spec")  # it can't be fetched; let the review go on
        return None
    if not todo and not need_spec:
        return None

    own = (event.get("agent_type") or "").startswith("skibidi:") or not event.get("agent_id")
    if not own and state.bump("denied") > MAX_DENIALS:
        return None
    steps = []
    if todo:
        steps.append("Read in full, with the Read tool and no offset or limit: " + ", ".join(todo) + ".")
    if need_spec:
        shown = ", ".join(sorted("#" + r[1:] if re.fullmatch(r"n\d+", r) else r for r in refs))
        steps.append(f"Fetch the spec ticket named on your prompt's Spec: line ({shown}), with `gh issue view <n> "
                     "--comments`, or `gh api repos/<owner>/<repo>/issues/<n>` where that is refused, or Read if "
                     "it is a file. If it can't be fetched after 3 tries, go on and say so in your report.")
    deny(event, "Read first, then retry this call. " + " ".join(steps))


def post_tool(event, state):
    if not is_gated(event, state):
        return
    doc = doc_read(event)
    if doc:
        state.set(state.agent, f"read-{doc[0]}-{doc[1]}")
    if event.get("agent_type") == REVIEWER and spec_fetch(event, session_refs(state)):
        state.set(state.agent, "read-spec")


def main():
    event = json.load(sys.stdin)
    state = State(str(event.get("session_id")), event.get("agent_id"))
    kind = event.get("hook_event_name")
    if kind == "UserPromptExpansion" and flow_name(event.get("command_name")) in FLOWS:
        start_flow(event, state, flow_name(event.get("command_name")))
    elif kind == "SubagentStart" and is_gated(event, state):
        extra = " Then fetch the spec ticket on your prompt's `Spec:` line." if event.get("agent_type") == REVIEWER else ""
        answer(event, additionalContext="Your first calls: Read CONTEXT.md and CODEBASE.md at the root of the repo you "
                                        f"work in, whichever exist, in full.{extra} Other tool calls are denied until then.")
    elif kind == "PreToolUse":
        pre_tool(event, state)
    elif kind == "PostToolUse":
        post_tool(event, state)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # never stop a session because the gate broke
        print(f"read_first: {type(error).__name__}: {error}", file=sys.stderr)
