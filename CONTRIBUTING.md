# Contributing

Thank you for your interest in AICL.

## Before You Contribute
Please read:
- `README.md`
- `AGENTS.md`
- `spec/decisions/` (accepted ADRs; ADR-009 is proposed)
- `spec/vnext.md` and, for the proposed contract language, `spec/vnext-contract-2.md`
- `docs/MIGRATION_VNEXT.md`
- `WHY_AICL.md` and `MANIFESTO.md` for motivation

`spec/programming-reference-manual.md`, `spec/unified-spec-v1.0-draft.md` and `docs/kernel/` are non-normative research history.

For code changes run `npm ci`, `npm run setup` (once), `npm test` and `npm run benchmark`.

## Contribution Types
We welcome:
- formal critique
- language design proposals
- kernel grammar refinements
- proof system proposals
- WKG ontology design
- example programs
- reference implementation scaffolding
- tooling and validators

## How to Contribute
1. Open an issue describing the problem or proposal.
2. Explain whether it affects:
   - kernel
   - SHG
   - WKG
   - runtime
   - workflow
   - documentation
3. If proposing syntax or semantics, include:
   - rationale
   - example
   - compatibility impact
   - proof / policy implications

## Style
- be precise
- preserve attribution
- avoid hype-only edits
- prefer mechanical clarity over slogans
