---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.
disable-model-invocation: false
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree **one question at a time**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Keep the frontier to yourself. From it, ask only the **single most upstream question** (the one whose answer unblocks or reshapes the most others), with your recommended answer. Then wait for the user's answer before asking anything else. Never number a batch of questions, and never put a second question in the same message.

Format each question like so:

```
❓ **Q<n>** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

Open the message with one line restating the answer just settled ("Q3 settled: ..."), so the decision is on record, then the next question. Keep counting `n` across the whole session.

Each answer reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next single question. If an answer makes a question you were holding moot, drop it silently.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a sub-agent to find it; don't ask the user for anything you could look up yourself. Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the next question that doesn't depend on it now. The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.

---

By [Matt Pocock](https://github.com/mattpocock/skills), MIT license (see `LICENSE-mattpocock`). Changed here: it asks one question at a time instead of a round. References to other skills use this plugin's names.
