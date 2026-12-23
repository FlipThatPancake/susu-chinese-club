# Resolving clashes (exit 3 before pushing)

Read this when `ship.sh start`, `ship.sh "<message>"`, or `ship.sh land "<message>"` exits `3` *before* pushing because both sides changed the same files.

1. Suggest a side per file with the reason (newer, merged after review, the larger intended change) and wait for the user's pick, because the other side's edits get overwritten. `"Remote wins"` or `"local wins"` settles every file.
2. Run `git stash` on uncommitted edits so they can be recovered, merge, take the chosen side per file (or keep both where the user asked), and repeat the sync or ship.
