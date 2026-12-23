# Shipping through a pull request

Read this when the user asks for a PR (`"ship with PR"`, `"ship PR"`, `"PR to main"`, `"open a PR only"`), when `main` stays protected, or in a cloud session that cannot push `main`.

- Match open PRs (including drafts) to local/remote branches, verify whether changes already landed, and reuse any existing branch or PR for this work.
- Publish uncommitted edits or unpushed commits on the work branch with `ship.sh "<message>"`, then open or update its PR targeting `main`.
- If the user only asked for a PR (`"ship with PR"`, `"PR to main"`, `"open a PR only"`), stop here and give the commit, branch, and PR link.
- If the user asked to merge the PR, mark a reused draft ready for review, wait for required checks, and merge with a merge commit so the branch's commits land on `main` and the branch can keep working without clashing. Verify on GitHub that `main` contains the changes, then run `ship.sh sync-main`.
- If a required check fails, fix what you can on the work branch and retry (following the Markdown approval rules).
- If the PR conflicts with `main`, resolve it as a clash against `origin/main` before merging, then ship again.
- If GitHub refuses the merge, say why and leave the PR open.
