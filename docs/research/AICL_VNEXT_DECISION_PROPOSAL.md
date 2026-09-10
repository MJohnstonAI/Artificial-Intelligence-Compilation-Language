# AICL vNext trust-boundary decision proposal

Date: 2026-09-10. Status: PROPOSED; not an accepted ADR or implemented contract.
Companion: [initial verdict and evidence](AICL_VNEXT_INITIAL_VERDICT.md).

## Context and decision requested

The existing documents alternately make AI reasoning and deterministic checking the proof authority; they also conflate a content digest with approval and permit mutation after pinning. The current mandate explicitly stops automatic implementation on incompatible foundations. Resolve these together before a compiler can have an unambiguous trusted computing base.

Approve the following bounded resolution:

1. Agents propose requirements, plans, code, repairs and certificates. Independently executed deterministic checkers decide supported mandatory obligations. Model agreement cannot discharge them.
2. ICC content identity and issuer approval are separate. A digest detects changes relative to a trusted digest; it does not establish approval. Verify approval with a configured trust root, scope, revision and validity policy. Compiler processes cannot use the approver's signing key.
3. Finalize and hash the WKG snapshot before sealing the ICC. A local declaration creates a derived snapshot before approval. Afterwards, snapshots and approved ICC payloads are immutable; changed intent creates a new revision linked to its parent.
4. Begin with a versioned JSON profile, symbolic SHG, offline web target, deterministic templates and explicit evidence. Unsupported constructs fail. No broad AICL-Text parser, remote package manager, automatic production repair or multi-platform guarantee in the first slice.

This is one approval of a concrete architecture resolution, not a request to choose routine tools.

## Alternatives, disadvantages and reversibility

| Alternative | Assessment |
|---|---|
| Retain AI reasoning as mandatory checker | Reject: no independently replayable proof boundary |
| Implement the whole manual immediately | Reject: incompatible shapes and unconstrained semantics would be frozen into code |
| Abandon AICL | Premature: no measured prototype failure exists |
| Use existing tools without an AICL layer | Essential experimental baseline; may ultimately win |
| Narrow semantic compiler with conventional backends | Recommended: can isolate and measure the hypothesis |

Disadvantages: less initially expressible intent, curated adapter work, unsupported requests, and an explicit trusted checker/adapter/toolchain base. Deterministic checking is not automatically correct; adversarial tests and independent review remain necessary. Reversible: preserve original docs, add a profile rather than overwrite all syntax, and promote experimental semantics only after conformance evidence. A public-key approval implementation creates key lifecycle obligations; a local unsigned research mode may exist only if visibly non-approved and incapable of passing a production gate.

## Proposed stage contracts

All schemas below are proposed named records, not files already implemented. Every stage emits a result containing stage version, input/output digests and structured diagnostics. Cache entries are reusable only after digest validation, under the same checker/toolchain identity and target. Time-dependent approval/expiry and external attestations must be revalidated at release.

| Stage / owner | Inputs -> outputs / schema | Invariant and validation | Failure | Cache/provenance |
|---|---|---|---|---|
| Clarification / human + optional agent | Brief -> ProposedICC + clarification records | Unresolved ambiguity retained; no approval inferred from model confidence | Escalate material missing decisions | Proposal content + model/version/context; not trusted proof cache |
| Grounding / deterministic front end | Proposal + local declarations + snapshot -> ResolvedProposal + derived snapshot | Exact nominal references, unique IDs, no mutation of base | Unknown/ambiguous type or conflicting definition | Hash snapshot and resolved bindings |
| Approval / authorized principal | ResolvedProposal -> ICC + ApprovalEnvelope | Canonical payload, parent revision, scope, issuer and signature valid | Reject absent/invalid authority; research mode distinct | Approval identity retained; no automatic signing |
| Elaboration / compiler | ICC + snapshot -> SHG | Every requirement represented; endpoints and nominal types valid | Dangling reference, unsupported syntax | Compiler + ICC + snapshot hashes |
| Resolution / deterministic resolver | SHG + locked capability registry -> BindingPlan | Required properties satisfied; effects within scope; no silent vendor substitution | No valid binding or contradictory constraints | Registry/provider contract/evidence digests |
| Obligations / checker | SHG + plan -> ObligationSet + Evidence + ROM | Result binds property, model, checker and inputs; unknown is not pass | Mandatory unverified/failed property blocks release | Per-obligation dependency digests |
| Planning / compiler, optional proposed alternatives | Verified plan -> BuildGraph | Typed actions with declared inputs/outputs; no hidden dependencies | Cycle, unsupported action, unbounded search | Action key includes toolchain and environment |
| Generation / reviewed adapter | SHG + build plan + obligations -> staged artifacts + mappings | All supported semantics preserved; no undeclared effects or production secrets | Unsafe semantic drop or unknown node | Adapter/template digest; artifact hashes and origin refs |
| Build + QA / isolated executor | Staged artifacts + locks -> build/test/static evidence | Actual commands execute; exit codes and conditions recorded; output hashes checked | Failure, timeout, environment mismatch | Deterministic output cache; observations separate from reproducible payload |
| Release / policy verifier | Artifacts + evidence + approval -> release disposition | Required coverage, current authority, no drift, no unexplained files | Fail closed; do not auto-deploy | Signed/attested release manifest, tool identities |
| EIF / agent proposer + verifier | Failure observations + base revision -> PatchProposal + semantic diff | Bounded changed scope, fresh checks, independent tests preserved | Stale base, expanded authority or failed validation | Parent/patch/evidence digests; retained prior artifact for rollback |

## Small semantic model

Retain Goal/StateAnchor/Policy/Capability/Metric/Entity/Resource/Environment/Evidence identity from WKG. Each compiled requirement has an immutable ID, observable acceptance criteria and a link to the approved ICC. SHG attributes can hold typed data classification, residency constraints and target declarations. Compilation objects (artifact, binding, test, obligation) need not become new ontology authority.

Separate capability contract, implementation binding and runtime grant. For a binding `b` serving capability `c`, require its declared observable contract to refine `c` and its effects to be contained in the approved effects. A declaration check establishes that relationship only in the model. Emitted-code inspection and runtime containment address actual behavior.

Policy predicates start with decidable set membership, finite enums and bounded numeric comparisons. Units, scope and uncertainty must remain explicit. Residency is an allowed-location set checked for every modeled processing/storage destination. Secrecy is a classification restricting client sinks. Neither is a general compliance certificate. Unknown destinations, effects, predicates and target support fail closed.

Graph traceability must include requirement -> capability -> binding -> permission/effect -> source -> test -> artifact. Explain traverses these references rather than generating an unsupported narrative. Impact traverses dependency relations, not arbitrary semantic edges. Genuine joint dependencies use hyperedge participants; build actions have an independently validated DAG.

## Evidence and release semantics

Each obligation has `id`, `property`, `scope`, `required_mechanism`, `subject_refs`, `input_hashes`, `checker_id`, `checker_version`, `status`, `evidence_refs`, `assumptions` and `failure_action`.

Supported status meanings:

- `PROVEN`: checked formal derivation for a precisely stated model and assumptions.
- `VERIFIED_BY_STATIC_ANALYSIS`: named static procedure checked the specified artifact/model.
- `VERIFIED_BY_TEST`: executed test under recorded conditions; not a universal guarantee.
- `ASSUMPTION`: explicitly external or unvalidated premise.
- `UNVERIFIED`: no acceptable evidence, including checker timeout/unknown.
- `FAILED`: counterexample or failed check.

Status is not a scalar rank. Release evaluates whether each obligation's required mechanism and scope are met. A human risk acceptance changes disposition, never rewrites FAILED into PROVEN. Separate proof of a model property from proof that emitted source implements that model. Accessibility, latency, battery use, provider behavior and full legal compliance cannot be inferred from the existence of graph nodes.

## Target adapter and capability contracts

Proposed capability record: versioned semantic anchor; input/output contract; pre/postconditions; effects; required grants; data use/classification; secret references; target support; admissible policy predicates; conformance test IDs; provider contract hashes; cost/performance units and evidence dates. Unknown cost/performance stays unknown. Do not execute URIs in WKG `execution_signature` fields.

Proposed adapter record: adapter/version/digest; supported profile and node/edge kinds; required toolchain; target; accepted effects; lowering rules; emitted-file ownership; runtime guards; test obligations; provenance format; unsupported-feature diagnostics. Entry point consumes validated SHG and plan, never the natural-language brief. Output goes to staging before promotion.

Do not implement a semantic package manager yet. First test reuse with two local locked manifests. If justified later, use namespace ownership, immutable version/digest, transitive locks, constrained signatures and trust revocation. A valid package signature does not make package code safe. No arbitrary install scripts in a semantic package.

## Incrementality and EIF

Define an action key from canonical input digests, action definition, compiler/adapter/checker versions, lockfile, target and environment. Compare both old and new graphs: removed dependencies and policies must invalidate old dependents, not disappear from impact analysis. A global policy/registry change can legitimately invalidate the whole graph. Minimality means no unrelated rewrites under the declared dependency model, not mathematically minimal synthesis.

First change experiment: persisted todos -> session-only todos, removing persistent storage and its disclosure. Expected impact includes storage implementation, policy evidence, persistence tests and manifest. UI layout should remain unchanged unless dependent on that choice. Keep timestamps outside reproducible payloads. Validate fresh-build equivalence to the incremental result.

EIF initially produces offline patches. Check base hash, allowed changed requirements, file ownership, effect scope and preserved independent tests. Stage the patch, compute affected closure, rerun dependent obligations plus global invariants, build, compare and promote only after checks. If intent/policy changes, a new approved ICC is required. Retain the prior complete artifact and lineage for rollback; database migrations need a separate recovery design before supporting stateful production rollback.

## Threat model for the proposed slice

Assets: approved intent, signing keys, source ownership, dependency locks, test integrity, secrets and release artifacts. Untrusted inputs: brief, agent output, project text, candidate packages, external evidence and proposed patches. Trusted base: configured approval verifier, deterministic checks, reviewed adapter templates, runtime/build toolchain and OS isolation.

Controls: no command strings from ICC/SHG; fixed action vocabulary; no package hooks; allowlisted adapters; output path containment and symlink checks; resource/time limits; network denied unless declared; no production credentials in compiler/generator; signatures verified against configured authority; edits cannot delete independent failing tests; all unexplained generated-file changes rejected. Build execution belongs in a real sandbox; path checks alone are not a sandbox. Prompt instructions in project files cannot grant authority to generated agents or build actions.

Residual risks: compromised checker/toolchain, incomplete effect model, browser/runtime vulnerabilities, malicious-but-valid dependencies and inadequate tests. No implemented mitigation or production security guarantee is asserted by this proposal.

## Compatibility and adoption plan

| Old model | Proposed model | Migration |
|---|---|---|
| AI agent as proof authority | Independent checker; agents are producers | Deprecate conflicting execution-strategy statements, retain attribution/history |
| `signature: SHA256(content)` | Content hash plus approval envelope | Legacy records remain unsigned/unapproved; never silently upgrade |
| Grounding edits sealed inputs | Pre-seal derived snapshot; immutable compilation | Rebind changed snapshots through a new ICC revision |
| Broad AICL-Text grammar | Explicit experimental JSON profile first | Existing examples remain conceptual; no false parser compatibility |
| Proof tier plus informal success | Mechanism-scoped evidence and release disposition | Preserve tier mapping, replace narrative outcomes with expected results |
| General SHG/tensor aspiration | Symbolic typed SHG and separate build DAG | Derived tensors remain optional research projections |
| Runtime repair/recompilation ambiguity | Runtime containment; separate offline EIF compilation | No live mutation of approved kernel or intent |

Upon approval, create accepted ADRs for ICC immutability/approval, symbolic SHG, producer/verifier separation, capability/binding/grant distinction and complete provenance keys. Each should preserve context, alternatives, rationale, disadvantages and reversibility from this proposal. Do not mark them accepted merely because this report recommends them.

## First implementation acceptance test

1. Supply a 30–100-line declarative contract for an offline todo web app with persistent local state and explicit network denial.
2. Validate and compile through SHG into a working UI, state module, tests, architecture/binding plan, dependency/toolchain lock, policy/security evidence and provenance manifest.
3. Execute behavior tests, including create/toggle/delete/reload and prohibited-effect checks. Exercise the rendered UI; a file existing is not a successful application.
4. Rebuild in two equivalent isolated environments and compare artifact bytes. Record environment limits; do not infer cross-platform bit reproducibility from one machine.
5. Change persistence to session-only with a new contract revision; show semantic diff, removal impact, targeted regeneration and relevant checks. Compare incremental output to a clean full rebuild.
6. Reject malformed types, undeclared capability, unsupported target, stale/forged approval, changed pinned snapshot, unapproved policy edits and edited generated source.
7. Record all benchmark metrics from the mandate, including failed attempts, intervention and token accounting. Distinguish implementation-session costs from compiler-runtime model calls.

Only after this slice works should authentication, location, commerce and native targets be added. The enterprise service-resolution example remains the long-term serious demonstration; a todo benchmark is an engineering test, not a redefinition of AICL's purpose.
