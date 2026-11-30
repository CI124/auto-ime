# Issue tracker

Issues for this repo live in **GitHub Issues** on `CI124/auto-ime`, managed with the `gh` CLI.

## Prerequisites — not yet satisfied in this checkout

Both of these are currently missing, so every issue operation below will fail until they are fixed:

1. **This directory is not a git repository** (no `.git`). Fix:
   ```bash
   git init
   git remote add origin https://github.com/CI124/auto-ime.git
   ```
2. **The `gh` CLI is not installed**. Install it, then authenticate with `gh auth login`.

Verify from the repo root with `gh repo view CI124/auto-ime`. If that does not print the
project, the tracker is not wired up yet — fix it before running any issue skill.

## Reading issues

```bash
gh issue list --state open
gh issue view <number> --comments
```

## Writing issues

```bash
gh issue create --title "..." --body "..."
gh issue comment <number> --body "..."
gh issue close <number>
```

## PRs as a request surface

**Off.** External pull requests are not part of the triage queue. Only GitHub issues are
picked up by `triage` and friends. Flip this flag to "On" if PRs should be triaged too.
