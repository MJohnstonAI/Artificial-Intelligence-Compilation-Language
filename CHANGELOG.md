# Changelog

All notable repository-level changes should be documented in this file.

## Unreleased

### Added (2026-12-17, local, pending maintainer review)

- `spec/vnext.md`: the normative profile-1 specification cited by `AGENTS.md` but missing; diagnostic codes drift-tested against the compiler
- proposed profile `aicl.contract/2` (ADR-009, `spec/vnext-contract-2.md`, schema `contract-2.schema.json`): typed contract language with entities, state, operations, preconditions, invariants, a retention policy and information-flow labels
- `compiler/contract/`: one-pass diagnostics with JSON-pointer paths; bounded model checker (symmetry-reduced reachability with shortest counterexamples, bounded inductiveness, pairwise argument coverage); `offline-web/2` code generator with projection-scoped action keys; translation validation against the reference interpreter in a Node permission sandbox; reference-driven Chromium acceptance; SHG v2 with a regeneration-explanation check
- `examples/contracts/` (todo, service desk) and `tools/seal-research-contract.mjs` (development-only research approvals)
- `tools/benchmark.mjs` (referenced by `npm run benchmark` but missing): both profiles, byte-level incremental-vs-clean and clean-vs-clean comparison, seeded-defect experiment, baseline under the same browser acceptance
- `tests/contract.test.mjs`, `tests/e2e.test.mjs`, `npm run setup`

### Fixed (2026-12-17)

- profile 1: session builds now purge the `localStorage` copy left by an earlier persistent revision (retention); verified by the browser check
- profile 1: unit-test evidence records the measured pass count instead of a fixed number
- `README.md` no longer states that no reference compiler exists, and lists normative documents before research history

### Added (earlier)

- tracked index files for `kernel/`, `tools/`, `wkg/core/`, `wkg/domains/`, and `commentary/claude/`
- discovery and Phase 2 planning/reporting documents for repository normalization

### Changed

- strengthened cross-linking between the root README, spec layer, commentary, schemas, and flagship example
- normalized AI contributor guidance across `AGENTS.md`, `AI_CONTRIBUTOR_GUIDE.md`, and `SKILLS.md`
- corrected repository metadata in `CITATION.cff`

### Historical Baseline

- Phase 1 established the single canonical root `README.md`, normalized issue templates, and replaced license files with official legal texts
