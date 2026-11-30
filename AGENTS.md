# AGENTS.md

Guidance for coding agents working in this repo.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `CI124/auto-ime`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` at the repo root plus ADRs in `docs/adr/`. See `docs/agents/domain.md`.

## Repo notes

- `.gitignore` is whitelist mode: `*` ignores everything, then specific paths are re-included.
  A new top-level file stays out of git until it is whitelisted. See
  `docs/adr/0001-gitignore-whitelist-and-repo-self-check.md`.
  `AGENTS.md` and `docs/agents/` are whitelisted for this reason.
