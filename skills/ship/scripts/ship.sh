#!/usr/bin/env bash
# ship.sh — keep this copy and GitHub in step.
#   ship.sh start       fetch; bring in new commits when no file changed on both sides; report the rest
#   ship.sh sync-main   fetch; fast-forward local main (and its worktree) to origin/main
#   ship.sh land "msg"  check, commit, combine with origin/main, push main, fast-forward local main
#   ship.sh "message"   run every ship-checks/ file, commit, combine with GitHub, push current branch
# A cloud session (CLAUDE_CODE_REMOTE=true or SHIP_CLOUD=1) never pushes main.
# Exit codes: 0 done · 1 git or network failure · 2 usage, check failed · 3 clash, or local main could not fast-forward
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

CLOUD=0
if [ "${CLAUDE_CODE_REMOTE:-}" = true ] || [ -n "${SHIP_CLOUD:-}" ]; then CLOUD=1; fi
require_branch() {
  BR="$(git branch --show-current)"
  if [ -z "$BR" ]; then echo "ship: detached HEAD; switch to a branch first" >&2; exit 2; fi
}
WHEN='format:%b %d %H:%M'

DIRECT_GIT=0
is_proxy_err() {
  case "$1" in
    *"Failed to connect to 127.0.0.1"*|*"Could not resolve proxy"*|*"Failed to connect to localhost"*|*"proxy"*"Couldn't connect"*) return 0;;
    *) return 1;;
  esac
}
git_net() {
  if [ "$DIRECT_GIT" = 1 ]; then
    GIT_CONFIG_COUNT=3 \
      GIT_CONFIG_KEY_0=http.https://github.com.proxy GIT_CONFIG_VALUE_0= \
      GIT_CONFIG_KEY_1=http.proxy GIT_CONFIG_VALUE_1= \
      GIT_CONFIG_KEY_2=https.proxy GIT_CONFIG_VALUE_2= \
      git "$@"
  else
    git "$@"
  fi
}

fetch() {
  local d err
  for d in 0 2 4 8; do
    sleep "$d"
    if err=$(git_net fetch -q --prune origin 2>&1); then return 0; fi
    if [ "$DIRECT_GIT" = 0 ] && is_proxy_err "$err"; then
      echo "ship: proxy unreachable; retrying without proxy" >&2
      DIRECT_GIT=1
      git_net fetch -q --prune origin >/dev/null 2>&1 && return 0
    fi
  done
  return 1
}

# The ref this branch syncs with: its upstream, else origin/<branch> when that exists.
upstream() {
  local u
  if u=$(git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null) && git rev-parse -q --verify "$u" >/dev/null; then
    echo "$u"; return
  fi
  git rev-parse -q --verify "refs/remotes/origin/$BR" >/dev/null && echo "origin/$BR"
  true
}

# Files changed here since the split: local commits, uncommitted edits, new files.
changed_here() { { git diff --name-only "$1"; git ls-files --others --exclude-standard; } | sort -u; }

# Date and commit that last changed a file on a ref since the split; a merge shows as the merge.
last_change() { git log -1 --first-parent --date="$WHEN" --format='%cd, "%s"' "$1..$2" -- "$3"; }

# Prints a table and returns 0 when files changed both here and on $1.
clash_table() {
  local base both f here
  base=$(git merge-base HEAD "$1")
  both=$(comm -12 <(changed_here "$base") <(git diff --name-only "$base" "$1" | sort -u))
  [ -z "$both" ] && return 1
  echo "These files changed both here and on $1. Nothing was combined."
  echo "| File | This copy | $1 |"
  echo "|---|---|---|"
  while IFS= read -r f; do
    if [ -n "$(git status --porcelain -- "$f")" ]; then
      if [ -e "$f" ]; then here="saved $(date -r "$f" '+%b %d %H:%M') (not committed)"; else here="deleted (not committed)"; fi
    else
      here=$(last_change "$base" HEAD "$f")
    fi
    echo "| $f | $here | $(last_change "$base" "$1" "$f") |"
  done <<< "$both"
  return 0
}

# Lists the files a merge of $1 brought in, with the date and commit of each.
list_incoming() {
  local base=$1 ref=$2 f
  git diff --name-only "$base" "$ref" | sed -n 1,40p | while IFS= read -r f; do
    echo "  $f — $(last_change "$base" "$ref" "$f")"
  done
}

# Brings in $1 when nothing clashes. Returns 3 after printing a clash table.
bring_in() {
  local ref=$1 n base
  n=$(git rev-list --count "HEAD..$ref")
  [ "$n" = 0 ] && return 0
  if clash_table "$ref"; then return 3; fi
  base=$(git merge-base HEAD "$ref")
  git merge -q --no-edit "$ref" >/dev/null || { git merge --abort 2>/dev/null; echo "ship: merging $ref failed; nothing was changed" >&2; return 1; }
  echo "Brought in $n commit(s) from $ref:"
  list_incoming "$base" "$ref"
}

run_checks() {
  local bad=0 seen="" c real run
  local nested=()
  while IFS= read -r -d '' c; do
    nested+=("$c")
  done < <(find skills -type d -name vendor -prune -o -type f -path '*/ship-checks/*' -print0)
  for c in ${nested[@]+"${nested[@]}"} .agents/skills/*/ship-checks/* .claude/skills/*/ship-checks/* scripts/ship-checks/* tools/ship-checks/*; do
    [ -f "$c" ] || continue
    real="$(cd "$(dirname "$c")" && pwd -P)/$(basename "$c")"
    case "$seen" in *"|$real|"*) continue;; esac
    seen="$seen|$real|"
    case "$c" in *.mjs|*.js) run=node;; *.py) run=python3;; *.sh) run=bash;; *) continue;; esac
    "$run" "$c" --msg "$1" || bad=1
  done
  return "$bad"
}

# Runs every check until none changes the staged files, so each check sees what will be committed.
check_staged() {
  local tree _
  git add -A
  for _ in 1 2 3; do
    tree=$(git write-tree)
    run_checks "$1" || return 1
    git add -A
    [ "$(git write-tree)" = "$tree" ] && return 0
  done
  echo "ship: checks keep changing files" >&2
  return 1
}

start() {
  require_branch
  git rev-parse -q --verify HEAD >/dev/null || { echo "Sync check skipped: no commits yet."; exit 0; }
  fetch || { echo "Sync check skipped: fetching from GitHub failed."; exit 0; }
  local up rc=0 ref
  up=$(upstream)
  for ref in $up $([ "$BR" != main ] && git rev-parse -q --verify origin/main >/dev/null && echo origin/main); do
    bring_in "$ref" || rc=$?
  done
  [ -n "$up" ] && [ "$(git rev-list --count "$up..HEAD")" != 0 ] &&
    echo "$(git rev-list --count "$up..HEAD") local commit(s) on $BR are not on GitHub yet."
  [ -n "$(git status --porcelain)" ] && echo "This copy has uncommitted changes."
  local rows
  rows=$(git for-each-ref --sort=-committerdate --no-merged=origin/main refs/remotes/origin \
    --format='%(refname:short)|%(committerdate:relative)|%(subject)' 2>/dev/null |
    while IFS='|' read -r r when subj; do
      if [ "$r" = origin ] || [ "$r" = origin/HEAD ] || [ "$r" = origin/main ] || [ "$r" = "origin/$BR" ]; then continue; fi
      echo "  ${r#origin/} — last commit $when: $subj"
    done | sed -n 1,10p)
  [ -n "$rows" ] && printf 'Branches with work not on main yet:\n%s\n' "$rows"
  [ "$rc" = 0 ] && echo "Sync: $BR is up to date with GitHub."
  exit "$rc"
}

save() {
  require_branch
  local msg=$1 target=${2:-branch} up rc=0 before subject err note=""
  local -a push_args=(-q -u origin "$BR")
  subject=$(printf '%s\n' "$msg" | sed -n 1p)
  if [ "$target" = main ]; then
    [ "$CLOUD" = 1 ] && { echo "ship: a cloud session never pushes main; run ship.sh \"$subject\" and open a PR" >&2; exit 2; }
    push_args=(-q origin HEAD:refs/heads/main)
  elif [ "$CLOUD" = 1 ] && [ "$BR" = main ]; then
    echo "ship: a cloud session never pushes main; switch to a branch" >&2; exit 2
  fi
  check_staged "$subject" || { echo "ship: a check failed; nothing was committed" >&2; exit 2; }
  if git diff --cached --quiet; then echo "ship: nothing new to commit"; else git commit -q -m "$msg"; fi
  fetch || { echo "ship: fetching from GitHub failed; the commit is saved here only" >&2; exit 1; }
  if [ "$target" = main ]; then
    up=$(git rev-parse -q --verify refs/remotes/origin/main >/dev/null && echo origin/main || true)
  else
    up=$(upstream)
  fi
  if [ -n "$up" ]; then
    before=$(git rev-parse HEAD)
    bring_in "$up" || rc=$?
    [ "$rc" = 3 ] && echo "ship: your commit is saved here but not pushed. Choose a side per file, then ship again." >&2
    [ "$rc" != 0 ] && exit "$rc"
    # The merged tree is what gets pushed, and it may bring new checks: check it again.
    if [ "$(git rev-parse HEAD)" != "$before" ]; then
      check_staged "$subject" || { echo "ship: a check failed after bringing in GitHub's commits; nothing was pushed" >&2; exit 2; }
      git diff --cached --quiet || git commit -q -m "$subject (after merge)"
    fi
  fi
  for d in 0 2 4 8 16; do
    sleep "$d"
    if err=$(git_net push "${push_args[@]}" 2>&1); then
      :
    elif [ "$DIRECT_GIT" = 0 ] && is_proxy_err "$err" && {
      echo "ship: proxy unreachable; retrying without proxy" >&2
      DIRECT_GIT=1
      err=$(git_net push "${push_args[@]}" 2>&1)
    }; then
      :
    else
      case "$err" in
        *non-fast-forward*|*"[rejected]"*)
          echo "ship: push rejected (remote moved); re-run ship to combine" >&2; echo "$err" >&2; exit 1;;
        *protected*|*GH006*|*"[remote rejected]"*|*"Permission denied"*|*"Authentication failed"*)
          echo "ship: push rejected (not allowed); create a branch if needed and run ship.sh \"$subject\" for a PR" >&2; echo "$err" >&2; exit 1;;
      esac
      echo "ship: push failed, retrying..." >&2
      continue
    fi
    if [ "$target" = main ]; then
      echo "ship: pushed $(git rev-parse --short HEAD) to main"
      sync_main
    fi
    [ "$BR" != main ] && note=" (not main)"
    echo "ship: pushed $(git rev-parse --short HEAD) to $BR$note"
    exit 0
  done
  echo "ship: push failed after retries; the commit is saved here only" >&2
  exit 1
}

find_main_worktree() {
  local wt="" line
  while IFS= read -r line; do
    case "$line" in
      "worktree "*) wt="${line#worktree }";;
      "branch refs/heads/main") [ -n "$wt" ] && { echo "$wt"; return 0; };;
      "") wt="";;
    esac
  done < <(git worktree list --porcelain)
  return 1
}

sync_main() {
  local wt where="local main" ahead behind err note=""
  local -a g=(git) ff=(git fetch -q . refs/remotes/origin/main:refs/heads/main)
  [ "$CLOUD" = 1 ] && note=" (cloud copy only; local checkout not updated)"
  fetch || { echo "ship: fetch failed; local main unchanged" >&2; exit 1; }
  git rev-parse -q --verify refs/remotes/origin/main >/dev/null || { echo "ship: origin/main not found" >&2; exit 1; }
  wt=$(find_main_worktree || true)
  if [ -n "$wt" ]; then
    [ -d "$wt" ] || { echo "ship: main worktree at $wt missing; left untouched$note" >&2; exit 3; }
    where="local main at $wt"; g=(git -C "$wt"); ff=("${g[@]}" merge --ff-only -q refs/remotes/origin/main)
  else
    git rev-parse -q --verify refs/heads/main >/dev/null || { echo "ship: no local main branch$note"; exit 0; }
  fi
  ahead=$("${g[@]}" rev-list --count refs/remotes/origin/main..refs/heads/main)
  behind=$("${g[@]}" rev-list --count refs/heads/main..refs/remotes/origin/main)
  if [ "$behind" = 0 ]; then
    [ "$ahead" = 0 ] && echo "ship: $where matches origin/main ($("${g[@]}" rev-parse --short refs/heads/main))$note" \
                     || echo "ship: $where includes origin/main ($ahead local commit(s) ahead)$note"
    exit 0
  fi
  [ "$ahead" != 0 ] && { echo "ship: $where is $ahead ahead, $behind behind origin/main; left untouched$note" >&2; exit 3; }
  err=$("${ff[@]}" 2>&1) && { echo "ship: fast-forwarded $where to $("${g[@]}" rev-parse --short refs/heads/main) ($behind commit(s))$note"; exit 0; }
  echo "ship: $where could not fast-forward; left untouched$note" >&2
  [ -n "$err" ] && echo "$err" >&2
  exit 3
}

case "${1:-}" in
  "") echo "usage: ship.sh start | ship.sh sync-main | ship.sh land \"msg\" | ship.sh \"msg\"" >&2; exit 2;;
  start) start;;
  sync-main) sync_main;;
  land) [ -n "${2:-}" ] || { echo "usage: ship.sh land \"commit message\"" >&2; exit 2; }; save "$2" main;;
  *) save "$1" branch;;
esac
