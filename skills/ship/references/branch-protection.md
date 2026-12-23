# Allowing direct pushes to `main`

Read this only when GitHub rejects a direct push to `main` (for example `GH006` or a ruleset/protected-branch error).

## 1. Check what is blocking `main`
Run:
```bash
gh api repos/<owner>/<repo>/branches/main --jq '{protected, protection}'
gh api repos/<owner>/<repo>/rulesets --jq '.[] | {name, enforcement, rules: [.rules[].type]}'
```
*(On private free GitHub repos, the rulesets endpoint returns 403 because rulesets aren't enabled there.)*

## 2. Steps for the user (GitHub web UI)

**If a Repository Ruleset blocks `main`:**
1. Open the repo on GitHub → **Settings** → **Rules** → **Rulesets**. (If **Rules** is tucked under **Code, planning, and automation**, expand it first.)
2. Click the active ruleset targeting `main` (or the default branch).
3. Either uncheck **Require a pull request before merging** and **Restrict updates**, *or* keep them on and add **Repository admin** (or your user/app) to the **Bypass list** with mode **Always allow**.
4. Click **Save changes**.

**If a Classic Branch Protection Rule blocks `main`:**
1. Open the repo on GitHub → **Settings** → **Branches** → **Branch protection rules**.
2. Click **Edit** next to the rule matching `main`.
3. Uncheck **Require a pull request before merging** (and **Do not allow bypassing the above settings** / **Include administrators** if you only want admins allowed to push directly).
4. Click **Save changes**.

## 3. Retry or use a PR instead
- If the user updates the setting, re-run `ship.sh land "<message>"`.
- If the user prefers to keep `main` protected on this repo, push the work branch with `ship.sh "<message>"` and open a PR instead.
