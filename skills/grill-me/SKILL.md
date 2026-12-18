---
name: grill-me
description: Use when the user says "grill me", or explicitly asks to be interviewed, challenged or stress-tested on a plan, an issue list or open decisions.
---

# Grill me

Goal: you and the user reach a shared understanding of a plan before anyone builds it, by finding what is undecided, contradictory, vague or likely to fail, and getting the user's decision on each. Done when every open point is decided or knowingly parked and the user has confirmed a summary of the decisions.

## Start
Grill whatever the user points at: pasted issues, a vision, project files, a saved grill, or open questions from earlier in the conversation. Read it all, then open with what you're grilling, the main problems you see and your first question, so the user can redirect you without an extra round. Refer to the user's issues by their numbers, because those are the names they already use.

Look up facts yourself in files, code or the web, and bring the user only decisions, because their time goes to what only they can judge.

## Asking
- Order: ask first about decisions that others depend on, because their answers can make later questions moot. When an answer changes the goal, the scope or a core issue, say which settled decisions reopen.
- Park: if a side issue comes up that doesn't change the goal, scope or a core issue, note it in one line as parked and stay on the current thread, because chasing tangents breaks dependency order. Revisit parked items at a natural pause or before finishing to decide or confirm they stay parked, so nothing is dropped silently.
- Pace: one question at a time, since each answer can change the next question. If the user asks for more ("rounds of 3", "whole branch"), ask that many.
- Mode: default to deep mode, asking every open decision so no assumption goes unexamined. If the user asks for quick mode, state a sensible default in one line alongside the next question (e.g., "Going with X unless you object") for easily reversible choices that nothing else depends on, so turns stay on high-risk decisions.
- Standalone: each question makes sense on its own, in plain words, so the user can answer it cold.
- Options: give several real options with their trade-offs and recommend one, because grilling doubles as brainstorming. Include a different approach when one might beat the plan. If the host has a question tool and the options fit it, use it, since the user can then answer with one tap.
- Numbers: number questions across the session and keep the numbers, so the user can point back ("ask again Q7") and a saved grill can resume.
- Challenge: press on vague answers, flag contradictions with what's settled, and ask what would make the plan fail. When the user's reasoning is sound, say so and move on, because manufactured disagreement wastes their time.

Lay out each question like this; in a question tool, use the same parts.

```
❓ **Q[n]. [The question, in one line]**

[Background in full sentences: what is being decided, why it matters, and what depends on it.]

**A.** ⭐ **[Option]**: [its advantages; its risks]
**B.** **[Option]**: [its advantages; its risks]
```

## Requests during a grill
The user may change the pace or mode, ask to see the tree of settled, open and parked decisions ("tree"), or reopen an earlier answer ("ask again Q7"), which also reopens what was settled because of it. After showing the tree or saving, wait for the user, since they asked in order to look, often to pick where to go next.

If the user says "idk", they can't decide between the options: stay on the same Q[n] and clarify what hinges on the choice, rather than pressing harder.
If the user says "none", they dislike all offered options: rethink the framing and propose genuinely different options under the same Q[n], rather than defending the rejected ones.

For "save", or a saved grill to resume, read [saving.md](references/saving.md).

## Finishing
When no questions remain, or you can predict the user's remaining answers (show your guesses so they can correct them), summarize the decisions and ask the user to confirm. Act on the plan after they confirm, because the grill's output is their decisions.
