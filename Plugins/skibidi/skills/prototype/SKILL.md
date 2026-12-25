---
name: prototype
description: Build a focused, runnable throwaway experiment to answer a design, behavior, or technical feasibility question in the appropriate environment.
disable-model-invocation: false
---

# Prototype

A prototype is a small experiment that answers a specific question. Recommend a language, package, framework, and execution environment suited to what must be learned. If the user has not already chosen the environment, explain the recommendation and ask them to choose or confirm before building. Use the chosen environment; platform behavior generally needs the real target platform: for example, a Swift WidgetKit target in Xcode for a widget interaction, rather than a web simulation. An HTML logic demo or browser UI variants are optional patterns, not defaults: see [LOGIC.md](LOGIC.md) or [UI.md](UI.md) only when those forms fit the question.

## Define the experiment

State the question, what outcome would answer it, and the smallest experiment that can distinguish the possibilities. Identify the target platform, relevant OS versions and any simulator, device, entitlement, account or other prerequisites. A prototype can explore a user experience, validate a state model, or test a framework's actual capabilities. Keep its scope focused and mark it as experimental.

Before building in a Git repository, create or use an isolated prototype branch or worktree, following the project's conventions and preserving existing work. Build the experiment there, near the relevant code or in a scratch project as appropriate. If Git is unavailable, use an isolated scratch location and explain the limitation. Avoid changing production behavior just to run the experiment. Use simulated or disposable data unless real integration is necessary and authorized.

## Build and verify

Make the experiment runnable with clear setup and commands, and surface the observations that matter. Run the build and relevant checks in the real target environment when available. Distinguish a successful build from observed runtime behavior: for a widget button, for example, a compile alone does not show that a press works. Record the device or simulator and OS used, and any limits; if a required environment is unavailable, say what remains unverified rather than guessing.

Use TDD when requested, or when a small behavioral test can meaningfully answer or protect the experiment's question. When using TDD, call the `tdd` skill if available and follow its process: write a failing test for observable behavior, make it pass, and refine as needed. Tests complement, not replace, the manual or platform checks needed to establish actual behavior. For a disposable visual or hardware interaction, use the smallest suitable verification instead of inventing tests that merely mirror implementation.

## Capture and hand off

Record the question, setup and exact run steps, observed results, verdict, limitations, and links to relevant artifacts in the associated issue or other agreed durable location. Distinguish evidence from an unverified assumption. Link the prototype branch and, when available, its commit or artifact from the issue. Preserve the experiment in a retrievable form; follow the user's instructions on committing or pushing.

A planning spike informs a later spec or implementation ticket; it does not automatically promote prototype code into production. Carry validated decisions forward, and implement production behavior separately with suitable tests. If the question requires the user's judgment, present the result and wait for their decision; factual checks can be reported without inventing a human preference.

---

By [Matt Pocock](https://github.com/mattpocock/skills), MIT license (see `LICENSE-mattpocock`). This copy's wording differs from the current original. References to other skills use this plugin's names.
