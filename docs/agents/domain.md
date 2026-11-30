# Domain docs

## Layout: single-context

This repo is single-context — one glossary and one ADR log, both at the repo root.

| Doc | Path | Purpose |
|---|---|---|
| Glossary | `GLOSSARY.md` | Vocabulary whose meaning here differs from the general meaning |
| ADR log | `docs/adr/` | Architecture decisions, one file per decision |

## Reading rules for agents

- Read `GLOSSARY.md` before naming anything in code, docs, tests or issues.
- Use the glossary's term even when a synonym reads more naturally.
- If a concept has no entry, add one in the same change that introduces the concept.
- Read the ADRs touching an area before changing that area: `docs/adr/*.md`.
- ADRs are append-only. Never rewrite a decision — supersede it with a new ADR that links back.
- When an ADR and the code disagree, say which one is wrong. Do not silently pick one.
- This repo's docs are written in Chinese. Match the surrounding file's language when editing
  an existing doc; new agent-facing docs may be English.

## ADR format

Follow the six existing files in `docs/adr/`:

- Filename: `NNNN-kebab-case-title.md`, next free number.
- Header: `# ADR NNNN: Title`, then `- 状态：`, `- 日期：`, `- 相关：`.
- Body sections: `## 背景` (context), `## 决策` (decision), then consequences.
- Status values in use: `Proposed`, `Accepted`, `Superseded by NNNN`.

## Glossary format

- One term per entry, alphabetical.
- Each entry: the term, then a sentence or two on what it means here and what it does not.
- Definitions describe intent, not identifiers — keep code names out of the glossary.
