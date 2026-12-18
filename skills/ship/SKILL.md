---
name: ship
description: "Use when the user says \"ship it\", \"push now\", \"update the repo\", \"ship to main\", \"save my work\", \"PR to main\", \"open a PR\", \"sync\", \"pull\" or \"update from GitHub\", and at the start of a session."
---

# Ship

Goal: this copy and GitHub hold the same work, with nothing lost on either side. The user hands git and GitHub over entirely, so do every step yourself and ask only where a person must decide. Shipping merges to GitHub `main` by default because the user already reviews changes in chat; done when GitHub `main` contains the work and the user has the commit, branch, and PR link.
- If the user asks for a PR without merging (for example `"PR to main"` or `"open a PR only"`), stop after opening or updating the pull request targeting `main` and give the commit, branch, and PR link.

`scripts/ship.sh` in this skill's folder does the git work and stops wherever a person must decide; it runs from anywhere in the project. From a checkout, run `ship.sh start` at session start and for `sync`, `pull`, or `update from GitHub`. Run `ship.sh "<message>"` to check, commit, and push a work branch.
- Exit codes for `ship.sh`: 0 done · 1 Git or network failure · 2 check failed, detached HEAD, or cloud session on `main` · 3 a clash.
- Setup: read [setup.md](references/setup.md) when adding the Claude Code start hook or writing a check.

## Where it runs
- If there is a checkout, identify its GitHub repo and current branch, and work on a branch scoped to this chat (branching from GitHub `main` with only this chat's edits and commits if none exists yet) so work reaches `main` through PR checks without bundling unrelated changes. Isolate this chat's changes in a separate worktree if the checkout holds other work, because `ship.sh` stages the whole checkout.
- If the checkout, shell, or Git transport is unavailable, use authenticated GitHub tools for the steps they support, using the same approved changes. If a step still needs the user, report where the work is saved and the action needed.

## Session start
Tell the user what came in, any clash, and branches with work not on main.
If a start hook already ran `ship.sh start`, its output is the report.

## Before shipping
Verify what is already in flight so you do not duplicate PRs, re-ship landed work, or overwrite pending edits:
- Check the current GitHub `main` tip, accessible worktrees for uncommitted changes, local and remote branches for unmerged work, and GitHub for open pull requests (including drafts). Check other chats for this repo when the host exposes them, and note any source you could not inspect.
- Match branches to pull requests, verify whether their changes already landed (even through a different commit), and reuse any existing branch or pull request for this work (including a draft).
- Resolve overlapping or required changes under the approval and clash rules below. Continue shipping independent work and report what else is pending, with its branch, worktree, or PR link.

## Shipping
- Markdown: project Markdown goes through propose-changes first, because the user reviews every Markdown change before it is saved. After their ok, put `@approved` in the commit subject; propose-changes' check stops a commit without it.
- Approval scope: `@approved` covers only the batch the user approved. A later edit, however small, goes back through propose-changes.
- If a ship request accompanies approval of a proposed edit, save the approved edit and ship it in the same turn.
- Message: the user's, else a one-line summary of the session, imperative, at most 72 characters (git's subject length).
- Branch and PR: publish any uncommitted edits or unpushed commits on the work branch with `ship.sh "<message>"`, then open or reuse its pull request to `main` so required checks run and GitHub keeps PR history.
- Merge to main (default): mark a reused draft ready for review, wait for required checks, and merge the PR with a merge commit so the branch's commits land on `main` and the branch can keep working without clashing with its earlier work. Verify on GitHub that `main` contains the changes before reporting success.
- If you switched this checkout off `main`, return to `main` and fast-forward it after the merge so local `main` matches GitHub.
- If a local or required PR check fails, fix what you can on the work branch and retry, following the Markdown approval rules above.
- If the PR conflicts with `main`, treat it as a clash against `origin/main` under Clashes before merging (following Markdown approval rules if Markdown changes), then ship again.
- If GitHub refuses the merge, say why and leave the pull request open.

## Clashes
Exit 3 means both sides changed the same files, and nothing was combined. Suggest a side per file with the reason (newer, merged after review, the larger intended change) and wait for the user's pick, because the other side's edits get overwritten. "Remote wins" or "local wins" settles every file.
Then `git stash` uncommitted edits so they can be recovered, merge, take the chosen side per file (or keep both where the user asked), and repeat the sync or ship.

## Pushing
Push only on top of what GitHub already has, as the script does, because a force-push can erase commits this copy lacks.
