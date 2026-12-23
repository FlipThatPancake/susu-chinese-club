---
name: ship
description: "Use when the user says \"ship it\", \"push now\", \"update the repo\", \"ship to main\", \"save my work\", \"ship with PR\", \"ship PR\", \"PR to main\", \"open a PR\", \"sync\", \"pull\" or \"update from GitHub\", and at the start of a session."
---

# Ship

Goal: this copy and GitHub hold the same work, with nothing lost on either side. The user hands git and GitHub over entirely, so do every step yourself and ask only where a person must decide. Shipping lands straight on GitHub `main` and local `main` by default because the user works solo and reviews changes in chat; done when both contain the work (or you noted why local `main` could not update) and the user has the commit.
- If the user asks for a PR (for example `"ship with PR"`, `"ship PR"`, `"PR to main"`, or `"open a PR only"`), read [pull-requests.md](references/pull-requests.md) and follow it instead of landing on `main`.

`scripts/ship.sh` in this skill's folder does the git work and stops wherever a person must decide; it runs from anywhere in the project. From a checkout, run `ship.sh start` at session start and for `sync`, `pull`, or `update from GitHub`. Run `ship.sh land "<message>"` to land straight on `main`, `ship.sh "<message>"` to push a work branch, and `ship.sh sync-main` to fast-forward local `main`.
- Exit codes for `ship.sh`: 0 done · 1 Git or network failure · 2 check failed, detached HEAD, or cloud session pushing `main` · 3 clash, or local `main` could not fast-forward.
- Setup: read [setup.md](references/setup.md) when adding the Claude Code start hook or writing a check.

## Where it runs
- If there is a checkout, identify its GitHub repo and current branch, and keep this chat's work scoped (branching from GitHub `main` if needed) so unrelated work isn't bundled onto `main`. Isolate this chat's changes in a separate worktree if the checkout holds other work, because `ship.sh` stages the whole checkout.
- If the checkout, shell, or Git transport is unavailable, use authenticated GitHub tools for the steps they support, using the same approved changes. If a step still needs the user, report where the work is saved and the action needed.

## Session start
Tell the user what came in, any clash, and branches with work not on main.
If a start hook already ran `ship.sh start`, its output is the report.

## Before shipping
Verify what is already in flight so you do not re-ship landed work, duplicate an open PR, or overwrite pending edits:
- Check the current GitHub `main` tip, accessible worktrees for uncommitted changes, local and remote branches for unmerged work, and open pull requests (including drafts). Check other chats for this repo when the host exposes them, and note any source you could not inspect.
- Resolve overlapping edits under the approval and clash rules below. Continue shipping independent work and report what else is pending, with its branch, worktree, or PR link.

## Shipping
- Markdown: project Markdown goes through propose-changes first, because the user reviews every Markdown change before it is saved. After their ok, put `@approved` in the commit subject; propose-changes' check stops a commit without it.
- Approval scope: `@approved` covers only the batch the user approved. A later edit, however small, goes back through propose-changes.
- If a ship request accompanies approval of a proposed edit, save the approved edit and ship it in the same turn.
- Message: the user's, else a one-line summary of the session, imperative, at most 72 characters (git's subject length).
- Default (direct to `main`): run `ship.sh land "<message>"` to check, commit, combine with `origin/main`, push `main`, and fast-forward local `main` (and its worktree). If you switched this checkout off `main`, switch back afterward.
- If a local check fails, fix what you can and retry, following the Markdown approval rules above.
- If `sync-main` exits 3 (or `land` exits 3 *after* printing `ship: pushed ... to main`), leave local `main` untouched so local work isn't overwritten, and report why.
- If GitHub rejects a direct push to `main` due to branch protection or a ruleset, read [branch-protection.md](references/branch-protection.md) and give the user the steps to allow direct pushes (or offer to ship via a PR).
- If this is a cloud session (cannot push `main` directly), read [pull-requests.md](references/pull-requests.md).
- If this chat can't reach your local folder (e.g., a cloud session), say so instead of assuming local `main` updated.

## Clashes
If `start`, `ship.sh`, or `land` exits 3 before pushing (both sides changed the same files and nothing was combined), read [clashes.md](references/clashes.md).

## Pushing
Push only on top of what GitHub already has, as the script does, because a force-push can erase commits this copy lacks.
