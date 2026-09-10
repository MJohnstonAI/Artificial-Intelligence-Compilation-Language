# AICL vNext: initial architectural verdict and implementation blocker

Date: 2026-09-10. Status: review report; not adopted language semantics.
Originator: Marc Johnston, NeuroSync AI Dynamics Pty Ltd.

This report responds to the frontier research/redesign mandate. Section 27 of that mandate says to stop automatic architectural implementation when the current architecture contains mutually incompatible foundations. That condition was encountered. No compiler implementation, canonical rewrite, dependency installation, commit, or publication was performed. The proposed resolution is in [the decision proposal](AICL_VNEXT_DECISION_PROPOSAL.md).

## A. Executive finding

AICL should be evaluated as a small semantic contract language with a deterministic compiler and an evidence-carrying build protocol. Its useful abstraction is the explicit connection between agreed requirements, permitted effects, implementation choices, and evidence about resulting artifacts. Conventional languages should continue to implement algorithms and platform behavior.

The thesis survives as a bounded, testable hypothesis. A finite set of supported semantic contracts can be lowered through reviewed adapters and checked with deterministic validators. The repository does not establish that arbitrary human intent can be compiled into verified software, that graph reachability establishes implementation correctness, or that an AI-generated proof narrative is a certificate.

Keep the WKG identity model, symbolic SHG, explicit policy boundaries, and separation of static obligations from runtime observations. Reduce mandatory machinery: a global evolving ontology, tensor representation, multi-agent protocol, optimizer, and adaptive runtime are unnecessary to test the first useful compilation path. They remain research tracks.

There is no executable compiler to redesign. The immediate work is to reconcile incompatible trust contracts before building the first one. The most consequential conflict is between deterministic verification in the kernel and AI reasoning as the proof checker in the execution strategy. A second conflict concerns sealing: the documents alternate between cryptographic approval and a self-computable content digest. A third allows grounding to mutate already-pinned input state.

Recommendation: **NARROW RESEARCH PROTOTYPE**, conditional on adopting the proposed trust boundary. Preserve attribution and historical research. Demonstrate one offline web application, then a meaningful requirement change with measured invalidation and repeatable output. Do not claim novelty or superiority to existing coding agents until controlled comparisons exist.

## B. Current architecture verdict

### Inventory and evidence boundary

`git ls-files` returned 103 tracked files before this report. Inspection covered the repository inventory, canonical read-order documents, kernel contracts, grammar, schemas, examples, execution protocols, research tracks, and governance/roadmap material. This is an initial architectural audit, not an exhaustive sentence-by-sentence reconciliation of every historical commentary file.

An inspection using Python's standard JSON parser successfully parsed all seven tracked JSON files. The only tracked conventional source file was `wkg/core/schema.ts`, containing type declarations. There were zero standalone `.aicl` files, zero files under `tests/` or `test/`, and no `package.json`, `pyproject.toml`, `Cargo.toml`, `Makefile`, or `CMakeLists.txt`. The contradiction corpus contains seven described cases, not an executable test harness.

| Component | Verdict | Actual state | Disposition |
|---|---|---|---|
| Intent/ICC concept | SALVAGEABLE | Prose and permissive JSON schema; no issuer verification | REFINE |
| WKG identity/state split | STRONG conceptually | TypeScript and JSON definitions; illustrative snapshot/delta | KEEP |
| WKG hashing/governance | REWORK | Hash placeholders; mutation/sealing order inconsistent | REFINE |
| Kernel grammar | REWORK | EBNF draft; no parser | MIGRATE supported subset |
| SHG | SALVAGEABLE | Useful logical contract; no machine schema or builder | REFINE |
| Proof tiers | SALVAGEABLE | Valuable mechanism distinction; inconsistent failure rules | REFINE |
| Policy/IFC/capability enforcement | MISSING implementation | Declarations and intended rules only | Implement bounded subset |
| HAIG/PACT | SALVAGEABLE | Protocol sketches; no runtime/signature implementation | KEEP outside first compiler |
| AI reasoning as trusted compiler | REMOVE from trusted path | Explicit execution-strategy proposal | DEPRECATE that authority claim |
| Materializer/build/QA | MISSING | Interface prose and requested future outputs | Implement one adapter |
| EIF/incremental compilation | MISSING | Runtime repair descriptions; no invalidation engine | EXPERIMENT offline first |
| Packages/target registry | MISSING | Import syntax and examples | Defer ecosystem |
| Tensor/neural/meta-circular tracks | SALVAGEABLE research | Explicitly experimental | KEEP isolated |
| Quantum-state anchors | REMOVE from active design | Already rejected | KEEP rejection record |

### Blocking contradictions and precise alternatives

1. **Who verifies?** `AI-Execution-context/ai-native-implementation-strategy.md`, lines 6 and 18, makes the compiler an AI agent and proof checking AI reasoning. `docs/kernel/semantic/OPERATIONAL_SEMANTICS.md`, Stage 5, requires the compiler's static analysis engine; `PROOF_TIER_SEMANTICS.md` makes heuristic AI assessment Tier 3. These cannot both authorize mandatory static proof discharge. Alternative: AI can author compiler code and propose certificates; a separately executed, versioned checker determines acceptance. Author identity does not define execution semantics.

2. **Digest versus approval.** `AI-Execution-context/AI_BUILD_PROTOCOL.md`, Stage 7, requires `signature` to be SHA-256 over ICC content. `docs/kernel/semantic/AICL_KERNEL_v0.1.md`, Axiom 4, requires a cryptographic signature. Anyone who changes an ICC can recompute its digest. Alternative: separate `content_hash` from an authenticated approval envelope, verified against externally configured issuer authority. A supplied public key does not establish that authority. Canonicalization and signatures solve different problems ([RFC 8785](https://www.rfc-editor.org/rfc/rfc8785.html), [RFC 8032](https://www.rfc-editor.org/info/rfc8032/)).

3. **Pinned inputs versus mutation.** `OPERATIONAL_SEMANTICS.md`, Stage 2, permits registering declarations in `W` by fork or inline after taking a sealed ICC as input. `AICL_STATE_MODEL.md`, section 2.1, requires a new ICC when the snapshot changes. Alternative: resolve provisional declarations into a derived snapshot before sealing; compilation takes immutable approved inputs. Resolved views are separate objects referencing the original contract, never edits to its signed payload.

### Other actionable defects

| Finding | Evidence | Mechanically stronger replacement |
|---|---|---|
| Hash compared to identifier | `AICL_STATE_MODEL.md` section 4 uses `I.wkg_snapshot_hash = W.snapshot_id` | Compare to verified `W.wkg_snapshot_hash`; check the digest against content |
| Tier 3 exception contradicts hard prohibition | `PROOF_TIER_SEMANTICS.md` line 46 permits an accepted-risk exception for Tier 2 or 3; line 49 unconditionally forbids Tier 3 satisfying Tier 1 | Risk acceptance never changes evidence status; release disposition is separate |
| Missing Tier 2 model behavior differs | Proof-tier failure table says missing/unresolvable model is an error; operational Stage 5 residualizes unavailable models | Distinguish invalid reference from valid model requiring runtime inputs |
| ROM allows and prohibits Tier 3 | Compile/runtime boundary schema permits `tier: 2 | 3`; completeness rules prohibit Tier 3 monitors | Separate monitor obligation identity from evidence tier; advisory results are not monitors |
| Grammar incomplete | `budget_decl` unreachable from `declaration`; `entity_decl` and `metric_decl` referenced without productions | Choose a versioned supported subset and reject unsupported forms |
| SHG examples exceed kind enumeration | SHG mapping uses `MetricNode` and `JoinNode`, absent from its node-kind list | Reconcile enum, schema, and conformance fixtures together |
| Illustrative relation violates declared domain | Snapshot's `state-anchor-db-runtime-footprint` uses `constrains` toward Policy; ontology permits Policy as source | Represent Policy-to-StateAnchor relation; validate domain/range beyond JSON shape |
| Example proof claims lack evidence | Minimal example PO-001..009 says Discharged; no checker exists; audit hook is asserted but absent from shown flow | Label expected outcomes; supply executable model, checks, and counterexamples |
| ICC schema cannot enforce semantic contract | Constraints accept arbitrary objects; signature/timestamp/hash are unrestricted strings | Closed versioned schemas plus referential, cryptographic, and semantic validators |
| Reproducibility omits toolchain | Same ICC/source claimed sufficient for identical compilation state | Include registry, compiler, adapter, solver, dependency, target, and environment identities |
| Non-goal conflated with prohibition | Consistency report suggests deriving AvoidGoal from all non_goals | Separate out-of-scope features from forbidden effects/states |

The minimal example's stated policy compatibility is not an executed legal or technical compliance result. Ordering `PolicyCheck` before `Executor` also does not prove that the executor validates identity, amount, or authorization, or that data cannot change between check and use.

### Dependency map and duplication

```text
Intent                 Representation       Semantic analysis
brief/HAIG (prose) ---> ICC (schema) ------> WKG types + rules (prose)
                                                   |
                                                   v
Feedback <--- QA <--- Build <--- Generation <--- Planning <--- Proof
 (prose)   missing   missing   interface only   SHG prose   rules only
```

Kernel entity and state-model documents duplicate ICC/ROM/SHG shapes with differences. The unified and working drafts are convergence pointers, not additional executable layers. The consistency/extraction reports predate companion SHG/HAIG/PACT definitions and still describe those definitions as missing. Execution-protocol references to `wkg/core/wkg-core.json`, `stage-definitions.json`, StudyPath fixtures, and parser/test outputs point to proposed files absent from the inventory. No abandoned executable prototype was found.

## C. Proposed vNext architecture — not adopted

```text
Brief -> optional agent clarification -> proposed contract + provisional anchors
      -> deterministic normalization/grounding -> owner approval envelope
      -> immutable ICC + WKG snapshot
      -> typed symbolic SHG -> capability/constraint resolution
      -> obligation checks -> approved binding/build plan
      -> reviewed target adapter -> staged source + tests
      -> isolated build/test/static checks -> evidence + artifact manifests
      -> release gate
Failure -> observation mapped to SHG -> constrained patch proposal
        -> affected closure -> recheck/rebuild -> review/promote or rollback
```

The compiler should own contract interpretation within a finite supported vocabulary, identity resolution, obligation derivation, traceability, adapter admissibility, and invalidation. It should not own general business algorithms, platform SDKs, all infrastructure, an IDE, a marketplace, arbitrary legal interpretation, or a replacement operating system.

Semantic requirements state what must hold. Capability contracts describe possible actions and effects, not issued authority. A platform binding selects an implementation. Runtime permission grants are separate, scoped and revocable. An authentication requirement may require recovery and a phishing-resistance property; an adapter may select a provider only when its evidence and target support satisfy the constraints. Vendor-specific requirements remain explicit binding constraints.

Use a symbolic SHG as canonical compilation IR, with JSON first. Retain WKG semantic identity. Requirements, source spans, build artifacts, tests, and provenance records can be compilation metadata; do not expand the WKG's nominal taxonomy merely to name each compiler object. Hyperedges express joint obligations. A separate action DAG executes builds; a semantic relation cycle must not automatically be treated as an illegal build cycle.

Detailed proposed stage contracts and acceptance rules are in the companion proposal. No surface-language grammar, platform framework version, or solver dependency was selected for implementation in this blocked pass.

### NeuroDesk

Keep AICL independent. NeuroDesk may later consume the same contract, inspect, explain, and build interfaces as another client, while owning UX and sandbox lifecycle. No NeuroDesk implementation is present in this repository; runtime/API compatibility is unassessed. Making AICL its internal application model now would introduce an unverified external dependency and prevent independent evaluation.

## D. Preliminary novelty assessment

This is a targeted primary-source comparison, not an exhaustive novelty or patent search. The full requested market/framework survey remains incomplete because implementation was stopped at the architectural blocker.

| Existing work | Known technique | AICL implication |
|---|---|---|
| [MLIR](https://mlir.llvm.org/docs/LangRef/) | Typed operations, extensible dialects, multiple lowering levels | Reuse these principles; a new IR alone is not novel. Adopt MLIR machinery only if it reduces demonstrated work |
| [Bazel](https://docs.bazel.build/versions/main/hermeticity.html), [Nix](https://nix.dev/manual/nix/2.25/advanced-topics/diff-hook) | Isolated input identities, build reuse, output comparison | Delegate actual builds; an artifact hash alone does not prove reproducibility |
| [OPA](https://www.openpolicyagent.org/docs) | Policy decisions separate from applications | Use an existing policy engine where justified; it does not prove emitted code obeys a decision |
| [seL4 capabilities](https://docs.sel4.systems/Tutorials/capabilities.html) | Unforgeable authority to access objects | An AICL capability name/registry entry is not an enforceable authority token |
| [Koka](https://www.microsoft.com/en-us/research/project/koka/) | Type and effect systems | Effect tracking is established; adapting it across generated artifacts requires evidence |
| [TLC](https://docs.tlapl.us/using%3Atlc%3Astart), [Z3](https://z3prover.github.io/papers/programmingz3.html) | Model checking and constraint solving | Use restricted encodings with explicit bounds; UNKNOWN/timeout cannot mean PASS |
| [Proof-carrying code](https://www.cs.cmu.edu/~fox/pcc.html) | Untrusted producer, independently checked certificate | A proof report without a checkable derivation is not PCC |
| [OMG MDA](https://www.omg.org/mda/faq_mda.htm) | Platform-independent models and transformations | Multi-platform semantic intent is not novel by itself |
| [MCP](https://modelcontextprotocol.io/specification/2026-07-28) | Standardized interaction with tools/context | Optional transport for proposals; not semantic authority or proof checker |
| [SLSA](https://slsa.dev/spec/v1.2/provenance) | Trace artifacts to source and production processes | Extend traceability upward to intent; do not replace supply-chain attestation |
| [WIT](https://component-model.bytecodealliance.org/design/wit.html) | Language-independent component interface contracts | Potential adapter interface substrate; does not itself specify product goals |

**KNOWN TECHNIQUE:** all mechanisms above. **AICL ADAPTATION:** WKG-bound requirements/effects linked through SHG to build/test evidence. **NOVEL COMBINATION:** plausible integration hypothesis, not established originality. **POTENTIALLY NOVEL CONTRIBUTION:** a precise cross-stage semantic-preservation and change-invalidation contract with measured benefit; none yet demonstrated. **UNPROVEN RESEARCH IDEA:** tensor-native advantages, autonomous ontology evolution, broad self-maintaining software, and superiority to unconstrained agent generation.

## E. Ranked fatal-risk register

Rank is architectural judgment, not a measured failure probability. Each risk is mitigable in a narrow prototype; broad/general guarantees remain unestablished.

| Rank | Failure and assumption | Earliest warning | Consequence | Least-complex mitigation |
|---|---|---|---|---|
| 1 | Verification theater: plausible reasoning treated as proof | Discharged result without checker/evidence digest | Unsafe release and loss of trust | Separate producer/verifier; scoped status and fail-closed gate |
| 2 | Intent approval can be forged by recomputing hash | Digest stored as signature | Silent scope/policy changes | Authenticated envelope over immutable content; external trust roots |
| 3 | Drift across signed inputs and source | In-place snapshot update or unowned source edits | Builds no longer mean approved intent | Immutable revisions, complete input hashes, reject unexplained edits |
| 4 | Capability metadata mistaken for containment | Adapter emits undeclared network/secret use | Exfiltration and privilege escalation | Reviewed adapter allowlist, OS isolation, measured effects |
| 5 | Ontology/DSL complexity exceeds value | More anchor curation than application work | Developers and agents bypass AICL | Finite local snapshot and small JSON contract first |
| 6 | Platform surface/version churn overwhelms adapters | Unsupported API/version silently substituted | Unreliable generated projects | One target, exact locked implementations, explicit unsupported errors |
| 7 | Maintenance/debugging opaque | Generated changes lack source/requirement cause | Users fork output and abandon compiler | Explain/diff commands; owned versus extension files; preserve edits |
| 8 | Costs and latency explode | Retries grow with graph size, no budgets recorded | Economically unusable compilation | No model calls in mandatory checks; bounded proposal budgets and caching |
| 9 | Agent/vendor/package compromise | Claimed API/evidence accepted from untrusted package | Build scripts/backdoors/permission creep | No arbitrary package execution; pinned manifests, independent checks |
| 10 | No advantage over ordinary tools | No controlled baseline or users outside project | Ecosystem never forms | Six benchmarks plus same-task agent baseline before package manager |

Performance, power, latency and accessibility need tests under named conditions; they cannot be established by an arbitrary confidence score. Framework/toolchain locks and observed build times belong in evidence. Debugging and cost metrics must include rejected attempts and human repair time.

## F. Actual changes in this pass

Only two supporting research reports were added:

- `docs/research/AICL_VNEXT_INITIAL_VERDICT.md` (this file).
- `docs/research/AICL_VNEXT_DECISION_PROPOSAL.md` (reviewable resolution, migration and prototype acceptance plan).

No implementation or canonical spec change was made. A pending proposal is not an accepted ADR. Existing research and origin attribution remain intact.

## G. Proof and verification status

| Check | Status | Evidence/limit |
|---|---|---|
| Repository inventory | PASS | 103 tracked baseline files enumerated |
| JSON syntax | PASS | 7/7 parsed with Python standard library; not schema validation |
| WKG illustrative relation domain | FAIL | StateAnchor emits `constrains`; normative domain is Policy |
| Foundation consistency | FAIL | Verification authority, approval, pinning conflicts above |
| JSON Schema validation | NOT IMPLEMENTED in repo / not run | Local Python `import jsonschema` failed: module unavailable; no dependency installed |
| Compiler/proof engine/build | NOT IMPLEMENTED | No runnable implementation discovered or created |
| Architectural analysis and literature survey | PARTIAL | Initial verdict and targeted primary sources; not full research completion |
| Implementation/runtime security | NOT IMPLEMENTED | No runtime containment or generated-code verification tested |

Node v24.14.1 and Python 3.13.4 responded to version checks. Those are observed host tools, not a committed toolchain lock. No application build or test is claimed to pass.

## H. Benchmark results and required measurements

| Benchmark | Current result | Required demonstration after resolution |
|---|---|---|
| A: Todo | NOT IMPLEMENTED | State, persistence, UI, generated build and behavior tests |
| B: Auth/private profile | NOT IMPLEMENTED | Cross-user denial, session handling, server secret isolation |
| C: Location/privacy | NOT IMPLEMENTED | Classification, explicit permission, incompatible residency rejection |
| D: Subscription | NOT IMPLEMENTED | External boundary and platform-policy constraints; no fake payment success |
| E: Web/Android/iOS | NOT IMPLEMENTED | Same observable contract tested on each target; unsupported target must fail |
| F: Requirement change | NOT IMPLEMENTED | Semantic diff, affected closure, no unrelated rewrites, rebuilt tests |

For every row, compilation/build/test success, intervention count, agent retries, tokens, build duration, provenance completeness, proof coverage, regenerated files and semantic drift are **not measured**, not zero. Proposed measurement definitions: provenance completeness = generated artifacts with verified input/requirement links divided by all generated artifacts; proof coverage = satisfied mandatory obligations divided by all mandatory obligations, stratified by mechanism. Missing obligations must count against coverage. Drift requires independent behavior/effect checks, not merely matching hashes.

## I. Next ten tasks, by dependency

1. Resolve the three foundational conflicts using the companion decision proposal.
2. Reconcile normative source precedence, ICC sealing order and proof-status rules; mark superseded execution claims.
3. Define closed ICC/SHG/obligation/ROM schemas and content canonicalization vectors.
4. Add a small valid WKG snapshot and adversarial resolution/hash/authority fixtures.
5. Implement deterministic structural, nominal, effect and policy checks with explicit unsupported errors.
6. Implement symbolic SHG derivation, explain traversal and semantic diff including deletion impact.
7. Define a capability binding contract and one reviewed offline web adapter.
8. Build and test benchmark A twice in isolated equivalent environments; preserve all evidence.
9. Implement benchmark F and constrained offline EIF proposals with rollback and tamper rejection.
10. Add B–E and controlled agent baselines before widening platform or package scope.

## J. Recommendation and stop disposition

**NARROW RESEARCH PROTOTYPE.** The sound central ideas justify an experiment, not a general compiler or ecosystem claim. The least irreversible path is a deterministic vertical slice beside historical specifications, with an explicit supported profile and reject-by-default behavior.

Implementation is paused under the user's mandate section 27, not because a local skill demands approval or automatic approval review rejected a tool action. The requested resolution is concrete: adopt independent deterministic verification, authenticated ICC approval distinct from hashing, and immutable pre-sealed snapshots. The companion proposal makes that decision reviewable. Approval would authorize reconciling those contracts and beginning the bounded implementation; it would not authorize production deployment.
