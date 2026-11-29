#!/usr/bin/env python3
"""Enumerate simple proposed deletion targets without following directory symlinks."""
import glob
import json
import os
import re
import shlex
import sys

LIMIT = 100


def preview(command, cwd):
    result = {"recognized": False, "files": [], "warnings": []}
    try:
        lex = shlex.shlex(command, posix=True, punctuation_chars=";&|<>()")
        lex.whitespace_split = True
        tokens = list(lex)
    except ValueError:
        result["warnings"].append("Unclosed quotes or unsupported shell syntax.")
        return result
    if not tokens:
        return result
    git = tokens[:2] == ["git", "rm"]
    if not git and tokens[0] not in ("rm", "unlink", "rmdir"):
        return result
    result["recognized"] = True
    if any(t in (";", "&&", "||", "|", ">", "<", "(", ")") for t in tokens):
        result["warnings"].append("Compound command or redirection is unsupported; the list is incomplete.")
        return result
    # shlex discards quote metadata, making glob expansion ambiguous. Report it
    # rather than pretending a quoted glob would expand.
    if any(c in command for c in ("'", '"')) and any(c in command for c in "*?["):
        result["warnings"].append("Quoted glob may be literal; expansion is unresolved.")
        return result
    targets = []
    options_done = False
    for token in tokens[2 if git else 1:]:
        if token == "--":
            options_done = True
        elif not options_done and token.startswith("-"):
            if token.startswith("--") and token not in ("--force", "--recursive", "--cached", "--dry-run", "--verbose", "--ignore-unmatch"):
                result["warnings"].append("Unsupported option: " + token)
                return result
        else:
            targets.append(token)
    for target in targets:
        if re.search(r"[$`{}~]", target):
            result["warnings"].append("Unresolved expansion: " + target)
            continue
        path = os.path.join(cwd, target)
        # Brackets or stars in the folder name itself are literal.
        matches = glob.glob(os.path.join(glob.escape(cwd), target)) if glob.has_magic(target) else [path]
        if not matches:
            result["warnings"].append("No matches for: " + target)
        for match in matches:
            if not os.path.lexists(match):
                result["warnings"].append("Target does not exist: " + target)
                continue
            result["files"].append(os.path.relpath(match, cwd))
            if os.path.isdir(match) and not os.path.islink(match):
                for root, dirs, files in os.walk(match, followlinks=False):
                    for name in sorted(dirs + files):
                        result["files"].append(os.path.relpath(os.path.join(root, name), cwd))
                        if len(result["files"]) >= LIMIT:
                            result["warnings"].append("List truncated at 100 entries.")
                            return result
            if len(result["files"]) >= LIMIT:
                result["warnings"].append("List truncated at 100 entries.")
                return result
    if not targets:
        result["warnings"].append("No supported deletion target found.")
    return result


if __name__ == "__main__":
    request = json.load(sys.stdin)
    print(json.dumps(preview(request["command"], request["cwd"])))
