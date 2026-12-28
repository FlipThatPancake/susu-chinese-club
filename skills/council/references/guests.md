# Calling guests

`scripts/` sits in the skill folder beside `references/`; call the scripts by full path, since they live outside the project. Both come from [chaseai-yt/council](https://github.com/chaseai-yt/council) (MIT), need Python 3.10+ and nothing else, and explain every option in `--help`.

- `ask.py` runs free-form rounds: an opinion, a back and forth, a guest's own version, a hand-off build. It prints one JSON line: `ok`, `answer` (the answer file's path), `error`, `warning`, `note`, `can_continue`, and which model ran.
- `runner.py` runs rounds tied to a plan file (`review`, `build`, `inspect`, `check`), so an approval holds only for the exact plan text it saw. It writes and prints `result.json`, whose `status` says whether the round completed.

`--host` is the CLI you run in: `claude`, `codex`, or `gemini` for Antigravity.

- First round: `python3 <scripts>/ask.py <seat> --host <host> --brief <file> --cwd <project>`.
- Next round, same conversation: `python3 <scripts>/ask.py --run-dir <run folder from the result> --brief <next file>`.
- A build: add `--write auto`, a fresh folder outside the project, then copy in what you reviewed.
- Which guests work: `runner.py seats --host <host>` checks installed and signed in at no cost. `ask.py --check --host <host>` sends each tool a tiny prompt, which uses a little quota, and saves which ones answered. `runner.py setup --host <host> --default-guest <seat>` saves the user's pick.
- `--allow`, `--own` and a saved `build_connectors` widen a guest (a shell, writes in the project, the user's connectors). Each needs the user's OK in this conversation, because the folder limit then stops holding. The result's `guest_setup` shows which setup ran.
- Model and effort: suggest one per guest, sized to the stakes; the user decides. Defaults if they have no preference: `codex` `gpt-6.2-sol` at medium and `gemini` `gemini-4-neon-medium`. Always pass `--model` so a config file can't pick it. Use `--model` and `--effort`, except `gemini` takes no `--effort` since effort is in its model id. Lists: `codex debug models`, `agy models`. Neither reports effort.
- Sessions: each round is saved in `~/.council/runs/<date>/<run>/` (brief, answer, events). Codex also keeps it under `~/.codex/sessions`; `agy conversations` lists agy's.
- What leaves the machine: the brief, every file it lists, and whatever the guest can read under `--cwd`, including images and code, all sent to the guest's provider (OpenAI for `codex`, Google for `gemini`, Anthropic for `claude`). The approval names these, for example "the brief, 3 screenshots and the add-on's code".
- Claude and Gemini guests can search and fetch the web in a read round, so leave out of the brief anything that must stay on this machine.

## Seats

- `codex`: its shell is sandboxed to its folder in every setup, so it is the seat for a build that has to compile or run tests. In a read or locked round it refuses a project, or a parent folder, with its own `.codex/config.toml`, since that file can start MCP servers the script cannot switch off. It does not report which model ran.
- `claude`: searches the project itself but has no shell in a read or standard write round, so paste diffs, git history and test output into the brief.
- `gemini` (Antigravity, `agy`): opens files only by path, so list every file to read and paste in any command output. It can be held to a folder only outside every project, so its builds go to `--write auto`. Its plugin hooks still run. On a high effort setting a review takes several minutes.

## On a Mac

- Read rounds were tested live (Codex 0.178, agy 1.6.0). Write rounds were not: after the first, check that it wrote only in its folder.
- The `python3` that ships with macOS is 3.9; use a newer one, such as Homebrew's.
- The Codex and Antigravity desktop apps leave no command for scripts to call. The user installs the CLIs (`brew install --cask codex`; Antigravity's CLI installer from antigravity.google, which puts `agy` in `~/.local/bin`) and signs in to each once interactively, since headless runs reuse saved credentials.
- Guest calls need the network, saved sign-ins and `~/.council`, which sandboxes block. The scripts run as `python3`, so excluding `codex` or `agy` in Claude Code does not help, and a sandboxed `seats` wrongly shows `signed_in: false`. Run the script call outside the sandbox, with the user's yes. Codex and Antigravity ask to run the call outside their sandbox, and that approval is the user's too.

## Host permission check

Separate from your question. Run the script as one plain command, interpreter path then script path, with no `cd`, loop or variable before it, so a rule can match. The user adds the rule.

- Claude Code: `"permissions": {"ask": ["Bash(<python> <scripts>/ask.py *)"]}` in `~/.claude/settings.json`; auto mode then prompts instead of blocking.
- Codex: `prefix_rule(pattern = ["<python>", "<scripts>/ask.py"], decision = "prompt")` in `~/.codex/rules/*.rules`.
- Antigravity CLI: `command(<python> <scripts>/ask.py)` in the `ask` list of `~/.gemini/antigravity-cli/settings.json`.
- Other clients: check their docs.
