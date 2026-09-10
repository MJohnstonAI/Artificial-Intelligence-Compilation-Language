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
