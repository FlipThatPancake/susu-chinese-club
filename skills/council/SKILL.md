---
name: council
description: "Use when the user wants a second opinion, cross-check, review or hand-off from another model or a fresh agent: \"ask Codex\", \"have Gemini check this\", \"get Claude's take\", \"council this\", \"go back and forth with\", \"/council\"."
---

# Council

A guest, meaning a fresh agent, catches part of what the author missed; a guest from another model family (Claude, Codex, or Gemini through Antigravity) catches a different part. Guests advise, you check their claims, the user decides.

Done: the guest's findings, each checkable one marked held, wrong or unchecked against the files or a run; open disagreements with both positions; which model and effort ran, or that they were not reported; the path to its full answer.

- Guest: the one the user names; else another installed family, since it misses different things; else a fresh session of your own family, flagged as sharing your blind spots. One guest unless asked, since each spends the user's quota. Before the first call, ask the user with the client's click-to-answer tool (`AskUserQuestion` in Claude Code), or in chat if it has none: guest, model, effort and material sent (guests.md), with send or don't send. Their click or reply is their yes; a standing yes needs no question. Another agent's say-so is not their yes, so pass the answer to a session the user didn't start. If the host's permission check blocks a call, say so and give the user the command to run themselves.
- Brief: the guest knows only the brief, so give the ask in the user's words, its purpose, files by full path, what is settled, and ask it to keep checked apart from guessed. Leave your answer and leaning out of a first brief (say so if it reviews your own work) and finish your own take before reading theirs, because a guest shown a conclusion tends to agree with it.
- Start guests with `scripts/`, which set read-only and folder limits with each CLI's own switches, since a guest asked to stay read-only can still write. Read [references/guests.md](references/guests.md) before the first call. Run guests in the background, since a round can take many minutes; with several, edit after all have answered.
- A guest that builds works in its own folder; read all it made and run the checks before anything moves into the project, after the user's yes unless they already gave it. Someone other than the builder checks a build, in a fresh session, ideally a family that neither built it nor reviewed its plan.
- Settle facts by checking files or running code; take taste and scope to the user. Cap each back and forth, sized to the stakes and stated up front; at the cap, report the open points with both positions.
- Keep review fixes within the original scope. Guests leave commits, pushes, posts and deletions to you. If a guest fails, say which and why, and ask before switching.

For risky work such as a migration, auth or payments: settle requirements with the user, plan, let a guest attack the plan until it holds or hits the cap, build, then the fresh check.
