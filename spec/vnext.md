# AICL vNext normative specification — profile `aicl.offline-todo/1`

Status: NORMATIVE for profile `aicl.offline-todo/1` under accepted ADR-001..ADR-008.
Originator: Marc Johnston, NeuroSync AI Dynamics Pty Ltd.

> Provenance of this text: `AGENTS.md` and the contributor guide cite this file, but it was absent from the repository. It was reconstructed on 2026-12-17 from the accepted ADRs, the closed schema `spec/schemas/vnext/profile.schema.json` and the reference compiler, and describes only implemented behaviour. **Maintainer review is requested.** Where this text and the schema or tests disagree, that is a development error (`AGENTS.md`): fix both.

Authority order: accepted ADRs > this specification > closed schemas > conformance tests > examples > research. A proposed second profile, `aicl.contract/2`, is specified separately in [`vnext-contract-2.md`](vnext-contract-2.md) and is **not** normative until ADR-009 is accepted.

The key words MUST, MUST NOT and MAY are used in their RFC 2119 sense.

## 1. Scope

Profile 1 compiles one approved Intent Contract (ICC) for an offline todo web application with a chosen storage lifetime (`persistent` or `session`) into a static web artifact, with evidence, provenance and a release disposition. It is a deliberately finite vertical slice that tests the trust boundary; it is not the product definition of AICL. Unsupported input MUST fail; nothing is accepted by default.

## 2. Records and closed schemas

All records are JSON values validated against `$defs` of `urn:aicl:vnext:1` (JSON Schema 2020-12, Ajv strict mode, `additionalProperties: false` throughout). The schema is generated from `tools/schema-source.mjs`; a test fails if the generated file drifts. Record types: `ICC`, `Requirement`, `ApprovalEnvelope`, `WKGSnapshot`, `Effect`, `CapabilityContract`, `CapabilityBinding`, `RuntimeGrant`, `Node`, `Edge`, `SHG`, `ProofObligation`, `EvidenceRecord`, `BindingPlan`, `BuildGraph`, `ArtifactRecord`, `ArtifactManifest`, `ProvenanceManifest`, `SemanticDiff`, `PatchProposal`, `ReleaseDisposition`.

Profile-1 constraints worth stating: `ICC.profile` is `aicl.offline-todo/1`; `target` is `web.offline`; exactly two requirements; `policies.network` and `policies.secrets` are `deny`; `policies.storage` is `persistent` or `session`; `CapabilityBinding.secretRefs` MUST be empty; `ReleaseDisposition.production` is always `false`.

## 3. Canonical identity

`canonical(x)` is RFC 8785 (JCS) serialisation restricted to a JSON domain: finite numbers with magnitude at most 2^53−1, strings without unpaired surrogates, arrays, plain objects, booleans and null. Anything else fails with `CANONICAL`. `digest(x)` is the lowercase hex SHA-256 of the UTF-8 canonical form. A digest identifies content; it is **not** approval (ADR-002).

## 4. Approval and lineage (ADR-002, ADR-003)

Compilation takes an ICC, the WKG snapshot it was sealed against, an `ApprovalEnvelope` and a trust root `{authority, scope, publicKey}` configured outside the input. Verification, in order:

1. Schema-valid ICC, snapshot and envelope (`SCHEMA`).
2. `digest(snapshot) = icc.snapshot` (`SNAPSHOT_HASH`). Snapshots are immutable after sealing; changes require a new ICC revision.
3. `envelope.icc = digest(icc)`, `envelope.revision = icc.revision`, `envelope.parent = icc.parent` (`APPROVAL_CONTENT`).
4. `envelope.scope = "research-build"` and equals the trust scope; `envelope.authority` equals the trust authority (`AUTHORITY`).
5. `notBefore ≤ now < expires` (`STALE_APPROVAL`).
6. Ed25519 signature over `canonical(envelope without signature)` verifies with the trust public key (`SIGNATURE`).
7. Revision 1 has `parent = null` and no parent record; revision n > 1 requires the parent record with `digest(parent) = icc.parent`, the same `id` and `revision = n − 1` (`LINEAGE`).

The repository's fixture authority (`tests/fixtures/research-trust.json`, private key committed for reproducibility) is public and MUST NOT be treated as production authority.

## 5. Grounding and capability resolution (ADR-004, ADR-005)

Against the closed offline registry (`registry/offline.json`, exactly the keys `bindings`, `capabilities`, `effects`, else `REGISTRY`):

- Every registry anchor and every requirement goal resolves in the sealed snapshot with the expected ontology type (`TYPE`).
- The requirement capabilities are exactly `todo.manage` and `storage.<policies.storage>`; each requirement's goal and acceptance equal the registry capability's (`CAPABILITY`).
- Exactly one reviewed binding exists for each capability and target (`BINDING`); its effects equal the capability's effects (`EFFECT`); no effect has kind `network` (`NETWORK`); a storage effect's lifetime equals `policies.storage` (`POLICY`). The reviewed capability→binding mapping is finite (`BINDING`).
- The result is a `BindingPlan` with one `RuntimeGrant` per binding (actor `actor.browser`, scope `research-browser-origin`). A capability, a binding and a grant are distinct records; none implies another.

## 6. Semantic hypergraph (SHG)

The compiler derives a typed graph (`SHG`, version `1`) linking ICC → requirement → goal → capability → binding → effect/permission → data flow → artifact/test/proof obligation. Validation: node kinds from the closed list; anchored kinds (Requirement, Goal, Capability, Effect, Policy, Data, State) resolve with the right snapshot type and internal nodes have `anchor = null` (`TYPE`); every reference exists (`DANGLING`); unique ids (`DUPLICATE`); each node's `refs` equal the targets of its `depends_on` edges (`GRAPH`); a `jointly_requires` hyperedge has at least three distinct participants (`HYPEREDGE`) and is a semantic constraint, not a build dependency.

`explain(id)` returns the transitive `refs` closure (`UNKNOWN_ID` if absent). `impact(ids)` returns the reverse closure plus sources of joint edges whose targets are affected. `semanticDiff(a, b)` returns added, removed and changed nodes (the `icc` envelope node excluded) and the union of the impact of removals/changes in `a` and additions/changes in `b`.

## 7. Build graph and incremental compilation (ADR-007, ADR-008)

The build graph (version `1`) uses the closed operation vocabulary `emit`, `node-test`, `browser-test`, `verify`; no command string from the ICC or SHG is ever executed. Action ids are unique (`DUPLICATE`), dependencies exist and are acyclic (`DANGLING`, `BUILD_CYCLE`), each output file has exactly one owner (`OWNERSHIP`) and a safe name (`PATH_ESCAPE`). Each emit action has `key = digest({name, inputs, mode})` where `inputs` are the digests of all compiler files, the registry, the schema and the toolchain (Node version, platform, architecture, lockfile).

A build into an existing output first verifies it (§9). A different ICC requires a `PatchProposal` whose base, parent and next digests match the approved lineage and whose only difference, after normalisation, is the storage lifetime (`PATCH`). Only actions whose key changed are re-emitted; the reused bytes MUST equal a fresh full lowering (`CACHE`).

## 8. Lowering, checks, evidence and release (ADR-006)

The `offline-web/1` adapter (`compiler/adapter.mjs`) emits reviewed template files plus `storage.mjs`, `storage.test.mjs` and `package.json` for the chosen lifetime (`ADAPTER` if the plan has no matching graph binding or an unsupported storage mode). In `session` mode, `load()` MUST remove the `localStorage` copy left by an earlier persistent revision, so data does not outlive the approved lifetime.

Files are written to a staging directory beneath `output/`, never through a symbolic link (`SYMLINK`, `PATH_ESCAPE`). Then:

- Generated `node:test` suites run in Node permission mode with read-only access to the staging directory; the evidence records the measured pass count (`UNIT_TEST` if any fail or none run).
- A browser acceptance check (`compiler/browser-check.mjs`) that does not import generated logic exercises create, toggle, delete, reload, storage lifetime in a fresh isolated context, text injection, retention purge (session mode) and a prohibited network probe that the emitted CSP MUST stop (`BROWSER`).

Four mandatory obligations are recorded with mechanisms `schema-and-effects/1`, `owned-template/1`, `node-test/1`, `browser-test/1`. Evidence statuses are `PROVEN`, `VERIFIED_BY_STATIC_ANALYSIS`, `VERIFIED_BY_TEST`, `ASSUMPTION`, `UNVERIFIED`, `FAILED`; status is not a scalar rank. The release gate accepts an obligation only if its evidence has the obligation's mechanism, the status that mechanism can produce (`VERIFIED_BY_TEST` for `*-test/1`, otherwise `VERIFIED_BY_STATIC_ANALYSIS`) and the build's input hash. Duplicate evidence fails (`EVIDENCE`). Any missing, failed, unknown or mismatched evidence yields `REJECTED`; otherwise `RESEARCH_READY`. A build that is not `RESEARCH_READY` fails (`RELEASE`). `production` is always `false`.

Each emitted file's manifest origin MUST be an SHG node (`PROVENANCE`). The provenance manifest binds ICC, snapshot, SHG, compiler, registry, schema, toolchain, artifact manifest and approval digests. Promotion renames staging into place only after every check; the previous output is retained as a rollback snapshot.

## 9. Output verification

`verify` requires an artifact manifest (`OWNERSHIP`), exactly the manifest's files plus `artifact-manifest.json`, `provenance.json` and `release.json` (`OWNERSHIP`), matching hashes (`TAMPER`), re-verification of the stored approval and lineage, byte equality of every source file with a fresh lowering of the stored ICC (`TAMPER`; a manifest rewritten alongside edited source is not trusted) and a provenance manifest that binds the artifact manifest (`TAMPER`).

## 10. CLI

`npm run aicl -- validate|graph|plan|build|explain|impact persistent|session [output-or-id]`, `diff`, `verify <output-path>`. An unknown mode fails with `CLI`. Failures print `{status: "FAILED", code, message}` and exit non-zero. Profile-2 commands are under `npm run aicl -- contract …` (see the contract-2 specification).

## 11. Diagnostic codes

This table is checked against the compiler source by `tests/contract.test.mjs`; a code raised but not listed, or listed but never raised, fails the build. It covers `compiler/core.mjs` (shared by both profiles), `semantic.mjs`, `build.mjs`, `adapter.mjs`, `browser-check.mjs` and `cli.mjs`.

| Code | Meaning |
|---|---|
| `SCHEMA` | Value does not satisfy its closed schema record, or the record type is unknown |
| `CANONICAL` | Value is outside the canonicalisable JSON domain |
| `SNAPSHOT_HASH` | Snapshot content does not match the digest the ICC (or SHG) was sealed against |
| `APPROVAL_CONTENT` | Envelope does not bind this ICC digest, revision and parent |
| `AUTHORITY` | Envelope issuer or scope is not the configured trust root |
| `STALE_APPROVAL` | Approval is not yet valid or has expired |
| `SIGNATURE` | Ed25519 signature does not verify |
| `LINEAGE` | Missing, mismatched or unexpected parent revision |
| `DUPLICATE` | Duplicate identifiers in a record set |
| `REGISTRY` | Registry is not the closed three-part offline registry |
| `TYPE` | Anchor missing or of the wrong ontology type; unknown node kind; invented anchor |
| `CAPABILITY` | Requirement capabilities or contracts do not match the profile and registry |
| `BINDING` | Not exactly one reviewed binding, or an unreviewed mapping |
| `EFFECT` | Binding effects differ from the capability's |
| `NETWORK` | A network effect was selected |
| `POLICY` | Storage effect lifetime differs from the approved policy |
| `DANGLING` | Graph reference or build dependency to an unknown id |
| `HYPEREDGE` | Joint edge with fewer than three participants |
| `GRAPH` | Node references and dependency edges disagree |
| `UNKNOWN_ID` | `explain` target not in the graph |
| `BUILD_CYCLE` | Build graph contains a cycle |
| `OWNERSHIP` | Output owned twice, missing manifest, or unexpected/missing files |
| `PATH_ESCAPE` | Output outside `output/` or unsafe file name |
| `SYMLINK` | Symbolic link in an output or compiler path |
| `PATCH` | Revision update without an in-scope proposal on the approved lineage |
| `CACHE` | Reused bytes differ from a fresh full lowering |
| `ADAPTER` | Plan/graph mismatch or unsupported storage in the adapter |
| `UNIT_TEST` | Generated tests failed or did not run |
| `BROWSER` | Rendered-UI acceptance, retention, network or page-error check failed |
| `EVIDENCE` | Duplicate evidence for one obligation |
| `RELEASE` | Release gate did not reach `RESEARCH_READY` |
| `PROVENANCE` | Artifact origin is not an SHG node |
| `TAMPER` | Output differs from its manifest or from the approved lowering |
| `CLI` | Unsupported command-line mode |

## 12. Non-claims

Tests are executed evidence, not proofs. Path checks are not an OS sandbox. Node permission mode limits generated-test file access but is not a hermetic build environment. Reproducibility is claimed only for identical compiler, toolchain and platform identity, as recorded in provenance.
