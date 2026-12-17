# vNext migration disposition

Approved by Marc Johnston on 2026-09-10 through the Architecture Approval and Implementation Authorization. This record precedes replacement of active architecture. Git preserves previous content.

| Material | Disposition | Reason / replacement / implication |
|---|---|---|
| Identity, origin, licensing, governance | KEEP | AICL remains an AI-native semantic programming language originated by Marc Johnston, NeuroSync AI Dynamics Pty Ltd |
| README, AGENTS, contributor guide | REPLACE | Point to one normative source hierarchy and runnable compiler |
| Kernel, PRM, unified/working drafts, WKG contracts | DEPRECATE as vNext authority | Inconsistent proof/sealing semantics; versioned vNext specification and schemas supersede them. Existing documents receive explicit non-normative banners; no automatic format compatibility |
| AI-Execution-context | DEPRECATE | Agent proof authority replaced by deterministic verification. Hash signatures become separate approval envelopes |
| Commentary, old examples, earlier audits | RESEARCH-ONLY | They are historical design evidence, never executable proof or current instructions |
| WKG semantic identity and declaration/observation distinction | REFINE | Finite immutable nominal snapshot; resolve before seal |
| Broad grammar, tensor/quantum/neural/autonomous research | RESEARCH-ONLY | Outside supported JSON profile and TCB |
| Legacy ICC/schema.ts/schema JSON | DEPRECATE | vNext closed schemas are a new explicitly versioned profile. Legacy payloads fail rather than being silently accepted |
| SHA256 called signature | REPLACE | SHA256 content identity plus Ed25519 approval envelope; legacy digest is not approval |
| Mutable sealed snapshot | REPLACE | New revision/parent lineage; no in-place upgrade |
| Proof tiers as acceptance shortcut | REPLACE | Mechanism-scoped evidence with separate release disposition |
| Runtime self-repair | REFINE | Offline constrained revision proposal, staging, checks, fresh-build equivalence |

No archive directory is introduced. Retained historical documents are visibly non-normative; no obsolete architecture is silently eligible for compiler use.

## Pending — proposed 2026-12-17, not approved

The rows below are proposals by an AI contributor awaiting the maintainer's decision. They do not change the approved disposition above.

| Material | Proposed disposition | Reason / implication |
|---|---|---|
| `spec/vnext.md` (cited as normative but absent) | ADD, review requested | Reconstructed from ADR-001..008, the closed schema and the compiler; describes implemented behaviour only; diagnostic table drift-tested against the source |
| Profile `aicl.contract/2` ([ADR-009](../spec/decisions/ADR-009.md)) | ADD as PROPOSED profile | Typed contract language, bounded model checking, translation validation. Additive: profile-1 payloads fail profile-2 validation and vice versa; no automatic conversion. Releases capped at `EXPERIMENTAL` until acceptance |
| Profile-1 session storage | REFINE (bug fix) | A persistent → session revision previously left the earlier `localStorage` copy in place indefinitely. Session-mode `load()` now purges it; the browser check verifies it. Emitted `storage.mjs`/`storage.test.mjs` bytes change for session builds |
| Profile-1 unit evidence | REFINE (bug fix) | Evidence text asserted a fixed test count; it now records the measured pass count |
