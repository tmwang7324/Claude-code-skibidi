"""Drives hooks/read_first.py the way Claude Code does: one process per event, JSON on stdin.

Run: python3 -m unittest discover -s Plugins/skibidi/tests
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "hooks" / "read_first.py"
REVIEWER, IMPLEMENTER = "skibidi:code-reviewer", "skibidi:implementer"


class Gate(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name).resolve()
        self.repo = self.make_repo("repo")

    def make_repo(self, name, docs=("CONTEXT.md", "CODEBASE.md")):
        repo = self.tmp / name
        repo.mkdir()
        self.git(repo, "init", "-q")
        for d in docs:
            (repo / d).write_text("x\n")
        self.git(repo, "add", "-A")
        self.git(repo, "commit", "-qm", "x", "--allow-empty")
        return repo

    def git(self, repo, *args):
        subprocess.run(["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@t", "-c",
                        "commit.gpgsign=false", *args], check=True, capture_output=True)

    def send(self, kind, agent=None, cwd=None, agent_id="a1", **extra):
        event = {"session_id": "s", "hook_event_name": kind, "cwd": str(cwd or self.repo), **extra}
        if agent:
            event |= {"agent_id": agent_id, "agent_type": agent}
        out = subprocess.run([sys.executable, "-I", str(SCRIPT)], input=json.dumps(event), text=True,
                             capture_output=True, env={**os.environ, "CLAUDE_PLUGIN_DATA": str(self.tmp / "data")})
        self.assertEqual((out.returncode, out.stderr), (0, ""))
        return json.loads(out.stdout)["hookSpecificOutput"] if out.stdout else {}

    def pre(self, tool, agent=None, **kw):
        tool_input = kw.pop("input", {})
        return self.send("PreToolUse", agent, tool_name=tool, tool_input=tool_input, **kw)

    def denied(self, tool, agent=None, **kw):
        return self.pre(tool, agent, **kw).get("permissionDecision") == "deny"

    def do(self, tool, agent=None, **kw):
        """A call that is allowed and succeeds."""
        self.assertFalse(self.denied(tool, agent, **dict(kw)))
        self.send("PostToolUse", agent, tool_name=tool, tool_input=kw.pop("input", {}), **kw)

    def read_docs(self, agent=None, root=None, **kw):
        for d in ("CONTEXT.md", "CODEBASE.md"):
            self.do("Read", agent, input={"file_path": str((root or self.repo) / d)}, **kw)

    def start_reviewer(self, prompt):
        return self.denied("Agent", input={"subagent_type": REVIEWER, "prompt": prompt})

    # who is gated
    def test_plugin_agent_is_denied_until_both_docs_are_read(self):
        self.assertTrue(self.denied("Bash", IMPLEMENTER, input={"command": "ls"}))
        self.do("Read", IMPLEMENTER, input={"file_path": str(self.repo / "CONTEXT.md")})
        self.assertTrue(self.denied("Bash", IMPLEMENTER, input={"command": "ls"}))
        self.do("Read", IMPLEMENTER, input={"file_path": str(self.repo / "CODEBASE.md")})
        self.assertFalse(self.denied("Bash", IMPLEMENTER, input={"command": "ls"}))

    def test_each_agent_reads_for_itself(self):
        self.read_docs(IMPLEMENTER, agent_id="a1")
        self.assertTrue(self.denied("Bash", IMPLEMENTER, agent_id="a2"))

    def test_outside_a_flow_nothing_else_is_gated(self):
        self.assertFalse(self.denied("Bash"))
        self.assertFalse(self.denied("Bash", "Explore"))

    def test_build_flow_gates_sub_agents_but_not_the_main_session(self):
        self.pre("Skill", input={"skill": "skibidi:build-flow"})
        self.assertTrue(self.denied("Grep", "Explore"))
        self.assertFalse(self.denied("Bash"))
        self.assertFalse(self.denied("WebFetch", "web-fetch"))

    def test_wayfinder_and_grill_with_docs_gate_the_main_session_too(self):
        for name in ("skibidi:wayfinder", "grill-with-docs"):
            with self.subTest(name):
                self.send("UserPromptExpansion", command_name=name)
                self.assertTrue(self.denied("Bash"))
                self.assertTrue(self.denied("Grep", "Explore"))
        self.read_docs()
        self.assertFalse(self.denied("Bash"))

    def test_an_agent_that_cannot_read_is_let_through_in_the_end(self):
        self.pre("Skill", input={"skill": "build-flow"})
        self.assertEqual([self.denied("X", "custom") for _ in range(6)], [True] * 5 + [False])

    # which files count
    def test_a_partial_read_or_a_same_named_file_elsewhere_does_not_count(self):
        (self.repo / "sub").mkdir()
        (self.repo / "sub/CONTEXT.md").write_text("x")
        self.assertTrue(self.denied("Read", IMPLEMENTER, input={"file_path": str(self.repo / "CONTEXT.md"), "limit": 5}))
        self.assertTrue(self.denied("Read", IMPLEMENTER, input={"file_path": str(self.repo / "sub/CONTEXT.md")}))

    def test_missing_docs_are_not_required(self):
        only = self.make_repo("only", ("CODEBASE.md",))
        self.do("Read", IMPLEMENTER, cwd=only, input={"file_path": str(only / "CODEBASE.md")})
        self.assertFalse(self.denied("Bash", IMPLEMENTER, cwd=only))
        self.assertFalse(self.denied("Bash", IMPLEMENTER, cwd=self.make_repo("bare", ()), agent_id="a2"))

    def test_a_worktree_shares_reads_with_its_main_checkout(self):
        tree = self.tmp / "tree"
        self.git(self.repo, "worktree", "add", "-q", str(tree))
        self.assertTrue(self.denied("Bash", IMPLEMENTER, cwd=tree))
        self.read_docs(IMPLEMENTER)
        self.assertFalse(self.denied("Bash", IMPLEMENTER, cwd=tree))

    def test_repo_is_found_from_the_call_when_the_session_runs_above_it(self):
        for call in ({"command": f"cd {self.repo} && ls"}, {"command": f"git -C {self.repo} log"}):
            self.assertTrue(self.denied("Bash", IMPLEMENTER, cwd=self.tmp, input=call))

    # the spec ticket
    def test_a_reviewer_needs_a_spec_line(self):
        self.assertTrue(self.start_reviewer("axis: Standards"))
        self.assertTrue(self.start_reviewer("Spec: the one we discussed"))
        self.assertFalse(self.start_reviewer("axis: Standards\nSpec: none"))
        self.assertFalse(self.start_reviewer("- **Spec:** https://github.com/o/r/issues/37"))

    def test_a_reviewer_fetches_the_named_ticket_before_anything_else(self):
        self.start_reviewer("Spec: o/r#37")
        self.read_docs(REVIEWER)
        self.assertTrue(self.denied("Bash", REVIEWER, input={"command": "git diff"}))
        self.assertTrue(self.denied("Bash", REVIEWER, input={"command": "gh issue view 370"}))
        for i, cmd in enumerate(("gh issue view 37 --comments", "gh api repos/o/r/issues/37")):
            with self.subTest(cmd):
                self.read_docs(REVIEWER, agent_id=f"r{i}")
                self.do("Bash", REVIEWER, agent_id=f"r{i}", input={"command": cmd})
                self.assertFalse(self.denied("Bash", REVIEWER, agent_id=f"r{i}", input={"command": "git diff"}))

    def test_a_local_spec_file_counts(self):
        self.start_reviewer("Spec: `.scratch/x/spec.md`")
        self.read_docs(REVIEWER)
        self.assertTrue(self.denied("Skill", REVIEWER))
        self.do("Read", REVIEWER, input={"file_path": str(self.repo / ".scratch/x/spec.md")})
        self.assertFalse(self.denied("Skill", REVIEWER))

    def test_an_unreachable_ticket_does_not_lock_the_reviewer_out(self):
        self.start_reviewer("Spec: #37")
        self.read_docs(REVIEWER)
        for _ in range(3):
            self.pre("Bash", REVIEWER, input={"command": "gh issue view 37"})
        self.assertFalse(self.denied("Bash", REVIEWER, input={"command": "git diff"}))

    # reviewers leave the checkout alone
    def test_reviewers_cannot_move_the_checkout(self):
        for agent in (REVIEWER, "skibidi:review-council"):
            self.read_docs(agent, agent_id=agent)
            for cmd in ("git checkout HEAD", "git switch main", "git reset --hard", "cd x && git checkout abc",
                        "git -C 'a b' checkout abc", "git --no-pager -c a.b=c checkout abc", "git diff; git stash",
                        "A=1 /usr/bin/git reset", "bash -c 'git checkout abc'", "x=$(git checkout abc)",
                        "git log\ngit checkout abc", "if true; then git checkout abc; fi", "gh pr checkout 3"):
                with self.subTest(agent=agent, cmd=cmd):
                    self.assertTrue(self.denied("Bash", agent, agent_id=agent, input={"command": cmd}))
            for cmd in ("git diff a...HEAD", "git show abc:src/checkout.py", "git log --grep reset", "git merge-base a b",
                        "grep -rn 'git checkout' docs", "git diff a -- checkout", "git -C x log checkout",
                        "git status -sb", "python3 -m unittest"):
                with self.subTest(agent=agent, cmd=cmd):
                    self.assertFalse(self.denied("Bash", agent, agent_id=agent, input={"command": cmd}))

    def test_implementers_and_the_main_session_can_still_use_git(self):
        self.read_docs(IMPLEMENTER)
        self.assertFalse(self.denied("Bash", IMPLEMENTER, input={"command": "git merge --ff-only batch/x"}))
        self.assertFalse(self.denied("Bash", input={"command": "git checkout main"}))

    def test_sub_agents_are_told_up_front(self):
        self.assertIn("Spec:", self.send("SubagentStart", REVIEWER)["additionalContext"])
        self.assertEqual(self.send("SubagentStart", "Explore"), {})


if __name__ == "__main__":
    unittest.main()
