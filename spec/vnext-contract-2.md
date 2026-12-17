# AICL contract profile `aicl.contract/2` — language specification

Status: **PROPOSED** under [ADR-009](decisions/ADR-009.md). Not normative until the maintainer accepts ADR-009; until then every release disposition is capped at `EXPERIMENTAL`.
Originator: Marc Johnston, NeuroSync AI Dynamics Pty Ltd. Shared approval, canonicalisation and output rules are those of [`vnext.md`](vnext.md) §3–4 and §9.

Schema: `spec/schemas/vnext/contract-2.schema.json` (`urn:aicl:contract:2`), generated from `tools/schema-source-contract2.mjs`. Reference implementation: `compiler/contract/`. Examples: [`examples/contracts/`](../examples/contracts/).

## 1. Design principles

1. **The contract is the program.** It is canonical JSON: one meaning per byte string, content identity by RFC 8785 digest, approval by a separate Ed25519 envelope.
2. **Total and decidable.** No recursion, loops, I/O, network, secrets or code. Every expression terminates; every operation has exactly one defined outcome.
3. **Checked, not trusted.** Agents write contracts; deterministic checkers decide. The compiler's own output is checked against an independent reference interpreter (translation validation).
4. **Machine-actionable failure.** All static diagnostics are reported in one pass, each with a JSON-pointer `path` and often a `hint`; behavioural failures carry a minimal counterexample trace.
5. **Effects are derived, never declared.** Storage and state effects follow from `state` declarations; nothing else is expressible.

## 2. Contract structure

```text
ICC = { profile: "aicl.contract/2", id, title, revision, parent, snapshot, target: "web.offline",
        entities[1..16], state[1..8], operations[1..32], invariants[0..32], requirements[1..32], policies }
```

| Element | Fields | Notes |
|---|---|---|
| Entity | `name`, `anchor` (WKG `Entity`), `label`, `fields[1..16]` | A record type |
| Field | `name`, `label`, `type`, `classification` | `public` < `personal` < `sensitive` |
| State | `name`, `anchor` (WKG `State`), `label`, `entity`, `maxItems` (1..10000), `lifetime` | Ordered collection; lifetime `none` < `session` < `persistent` |
| Operation | `name`, `anchor` (WKG `Capability`), `label`, `row`, `params[0..8]`, `requires`, `effect` | `row` names a state for per-item operations, else `null` |
| Param | `name`, `label`, `type`, `classification` | |
| Invariant | `id`, `label`, `holds` | Bool expression over state only |
| Requirement | `id`, `goal` (WKG `Goal`), `label`, `covers` | Names operations and states it asks for |
| Policies | `network: "deny"`, `secrets: "deny"`, `retention: {public, personal, sensitive}` | Maximum lifetime per classification |

Names (`^[a-z][a-zA-Z0-9]{0,31}$`) share one namespace across entities, states and operations. Reserved: `item`, `constructor`, `prototype`, `toString`, `valueOf`, `hasOwnProperty`, `isPrototypeOf`, `propertyIsEnumerable`, `toLocaleString`.

### Types

`{kind:"text", minLength, maxLength}` (length in UTF-16 code units), `{kind:"bool"}`, `{kind:"int", min, max}` (|bounds| ≤ 10⁹), `{kind:"enum", values}`. Types are refinements: a value outside its bounds is invalid wherever it appears.

## 3. Expressions

Each expression node is an object with exactly one key. Variables are `item` (the selected row, only in row operations) and quantifier variables; parameters are read with `param`.

| Form | Type rule | Evaluation |
|---|---|---|
| `{"lit": v}` | text (with literal value) / bool / int | `v` |
| `{"param": p}` | declared type of `p` | argument value |
| `{"get": [var, field]}` | field type | `var.field` |
| `{"not": e}`, `{"and": [e…]}`, `{"or": [e…]}`, `{"implies": [a,b]}` | bool → bool | boolean logic |
| `{"eq"/"ne": [a,b]}` | comparable types → bool | strict equality |
| `{"lt"/"le"/"gt"/"ge": [a,b]}` | int, int → bool | integer order |
| `{"add"/"sub": [a,b]}` | int, int → int | exact (bounded inputs cannot overflow 2⁵³) |
| `{"len": e}` | text → int | UTF-16 length |
| `{"trim": e}` | text → text | ECMAScript `String.prototype.trim` |
| `{"if": [c,a,b]}` | bool, T, T → T | conditional |
| `{"count": {in, as, where}}` | state, bool → int | items satisfying `where` |
| `{"all"/"any": {in, as, holds}}` | state, bool → bool | universal / existential |

Comparable: same base type; enum with enum sharing a value; enum with text literals that are all members. Comparing an enum with a non-member literal is rejected (`ENUM_VALUE`) because it is constant — this catches typos. Assigning to an enum field requires enum values or text literals that are members. Expressions have at most 256 nodes (`EXPR_SIZE`). Quantifier variables may not shadow (`SHADOWED_VAR`).

**Labels.** The label of an expression is the join of the classifications it reads (`param`, `get`); literals are `public`. The guard label (`pc`) of an operation is the label of `requires`.

## 4. Transition semantics

`step(state, op, args, row)` returns `{ok: true, state}` or `{ok: false, reason, detail}`. In order:

1. Unknown operation → `operation`.
2. Row operation with `row` not an index of `state[op.row]` → `row`. The selected record is bound to `item`.
3. `args` not a plain object with exactly the declared parameter names → `argument` (detail `null`); a parameter value outside its type → `argument` (detail = parameter name), in declaration order.
4. `requires` false → `precondition`.
5. Effect (all right-hand sides read the pre-state, i.e. assignments are simultaneous):
   - `insert {into, assign}`: if the collection holds `maxItems` → `capacity`; else append a record assigning every field exactly once.
   - `update {assign}`: replace the selected item with its fields updated.
   - `remove`: delete the selected item.
   - `removeWhere {from, as, where}`: delete every item satisfying `where`.
6. **Runtime monitor** on the post-state: every stored value satisfies its field type (`refinement`, detail `state.field`), then every invariant holds (`invariant`, detail = id), in declaration order. A violation rejects the transition; the state is unchanged.

`restore(parts)` decodes stored collections: a collection whose JSON is malformed, too long, has records with other keys or invalid values is discarded (`ok: false`); if the assembled state violates the monitor, the result is `initial()` with `ok: false`. Collections are independent of row order: all constructs are permutation-invariant.

## 5. Static checks (`contract-check/2`)

Schema; snapshot digest; every anchor resolves with the right type; unique names, fields, parameters, invariant and requirement ids; type bounds; typing of every expression; `insert` assigns every field, `update`/`remove` require a row, collection effects forbid one; requirement coverage — every operation and state is covered by a requirement, and every cover names one (no unrequested functionality); retention — a state's lifetime is at most the policy limit of every field classification it stores; information flow — for each assignment, `label(value) ⊔ pc` MUST flow to the target field's classification (personal data cannot reach a public field, explicitly or because a guard read it).

## 6. Bounded verification (`bounded-model-check/2`)

The obligation: *no accepted transition can make the runtime monitor fire*, i.e. preconditions are strong enough to preserve refinements and invariants. Two complementary procedures over small-scope domains:

- **Reachability**: breadth-first search from `initial()` to depth 4 (default), at most 3 items per collection, at most 50 000 states. States equal as multisets are identified (sound symmetry reduction, by permutation invariance). A violation reports the **shortest** trace (`INVARIANT_VIOLATION`).
- **Bounded induction**: from every state with at most 2 (else 1) items per collection, drawn from small item domains and satisfying every refinement and invariant, no single step may violate them (`NOT_INDUCTIVE`, with the pre-state). This finds defects beyond the reachability horizon; an unreachable pre-state means an invariant must be strengthened.

Value domains: text `""`, `" "`, `" b "`, a minimal valid string and a maximal-length string (as valid); int `min, min+1, 0, max−1, max`; enums all values; bool both. Argument combinations use the full product up to 32, otherwise greedy all-pairs coverage (recorded). Invalid-argument probes run at shallow depth for translation-validation coverage. Operations never accepted within bounds produce `DEAD_OPERATION` warnings. Fewer than 2 complete levels is an error (`BOUNDS`). The report (`model-check.json`, record `ModelCheckReport`) is evidence; its conditions state the bounds. **It is not a proof** and is never reported as `PROVEN`.

## 7. Lowering (`offline-web/2`) and translation validation

Each emitter receives only its projection of the contract (`compiler/contract/lower.mjs`): `model.mjs` (entities, states, operations, invariants — expressions compiled to JavaScript), `app.mjs` (UI labels and shapes), `storage.mjs` (application id and lifetimes), `index.html` (title, CSP `default-src 'none'; script-src 'self'; connect-src 'none'; …`), `model.test.mjs` (a reference-computed scenario), `package.json`, and the reviewed templates `ui.mjs` and `style.css`. An action key is the digest of the file's projection plus compiler, schema and toolchain identity, so a change that does not alter a projection cannot alter that file.

Storage keys are `aicl.<id>.<state>`; `persistent` uses `localStorage`, `session` uses `sessionStorage`, `none` keeps memory only. Loading purges copies held in a longer-lived store than the approved lifetime (retention after a lifetime downgrade).

**Translation validation (`differential-test/2`)**: the model checker's transcript (up to ~4 000 transitions, including rejections and probes) and a stored-data corpus are replayed on the generated `model.mjs` in Node permission mode with read-only access to staging. Every result MUST equal the reference interpreter's under canonical JSON (`TRANSLATION`). Contract strings reach generated code only through `JSON.stringify` and markup only through HTML escaping; the generated UI writes only via `textContent`/attributes.

**Browser acceptance (`browser-test/2`)**: a loopback server and fresh Chromium contexts replay the scenario through the rendered forms; after each step the DOM state (`data-value` of every field, and visible text) MUST equal the reference state; then reload, a fresh context with copied storage, retention purge, text-injection, page-error and a CSP-blocked network probe. It never imports generated logic.

## 8. Obligations, evidence, release, incrementality

Six mandatory obligations: `proof:contract` (`contract-check/2`), `proof:invariants` (`bounded-model-check/2`), `proof:source` (`owned-template/2`), `proof:translation` (`differential-test/2`), `proof:unit` (`node-test/2`), `proof:browser` (`browser-test/2`). Evidence and gating follow `vnext.md` §8 with checker version `0.2.0`. Disposition: `REJECTED` if any obligation is unsatisfied; otherwise `EXPERIMENTAL` while ADR-009 is PROPOSED (schema-enforced), `RESEARCH_READY` only once accepted. `production` is always `false`.

An existing output may be updated only by its direct approved child revision (`LINEAGE`) of the same contract id (`OWNERSHIP`). With unchanged compiler and toolchain, every regenerated file MUST be explained by the semantic diff of the SHG (`GRAPH`): the graph cannot silently omit a dependency. The SHG (version `2`) links requirement → goal → operation → field/state → effect → binding → artifact, with a joint retention hyperedge over every storage binding.

## 9. CLI

```text
npm run aicl -- contract check   <dir>/r<N>.icc.json            # proposal check: no approval needed; all diagnostics
npm run aicl -- contract build   <dir>/r<N>.icc.json [output/…] # approval rN.approval.json; parent found by digest
npm run aicl -- contract graph|explain|impact <dir>/r<N>.icc.json [node-id]
npm run aicl -- contract diff    <from.icc.json> <to.icc.json>
npm run aicl -- contract verify  <output/…>
```

`node tools/seal-research-contract.mjs <dir>/r<N>.icc.json` seals a draft (snapshot and parent digests) and signs it with the **public research fixture** authority — development only.

## 10. Diagnostic codes

Checked against `compiler/contract/*.mjs` by `tests/contract.test.mjs`. Shared approval and output codes (`APPROVAL_CONTENT`, `AUTHORITY`, `STALE_APPROVAL`, `SIGNATURE`, `CANONICAL`, `PATH_ESCAPE`, `SYMLINK`) are defined in `vnext.md` §11.

| Code | Severity | Meaning |
|---|---|---|
| `SCHEMA` | error | Contract or snapshot violates the closed schema |
| `CONTRACT` | error | Compilation stopped; carries the full diagnostic list |
| `SNAPSHOT_HASH` | error | Contract not sealed against this snapshot |
| `UNGROUNDED` | error | Anchor absent from the sealed snapshot |
| `ANCHOR_TYPE` | error | Anchor has the wrong ontology type |
| `DUPLICATE` | error | Name, id or record declared twice |
| `RESERVED` | error | Reserved name |
| `TYPE_BOUNDS` | error | `minLength > maxLength` or `min > max` |
| `UNKNOWN_ENTITY` | error | State refers to an undeclared entity |
| `UNKNOWN_STATE` | error | Expression, row or effect names an undeclared state |
| `UNKNOWN_FIELD` | error | Field not in the entity |
| `UNKNOWN_PARAM` | error | Parameter not declared by the operation |
| `UNKNOWN_VAR` | error | Variable unbound (`item` outside a row operation) |
| `UNKNOWN_EXPR` | error | Unsupported expression form |
| `SHADOWED_VAR` | error | Quantifier variable already bound |
| `EXPR_SIZE` | error | Expression exceeds 256 nodes |
| `TYPE_MISMATCH` | error | Ill-typed expression or assignment |
| `ENUM_VALUE` | error | Literal is not a member of the enum (constant comparison or invalid assignment) |
| `EFFECT_SCOPE` | error | Row/collection mismatch between `row` and effect kind |
| `MISSING_ASSIGN` | error | Insert leaves a field unassigned |
| `DUPLICATE_ASSIGN` | error | Field assigned twice |
| `UNKNOWN_COVER` | error | Requirement covers an unknown name |
| `UNREQUIRED` | error | Operation or state covered by no requirement |
| `RETENTION` | error | Lifetime exceeds the policy for the stored classification |
| `FLOW` | error | More restricted data flows into a less restricted field |
| `UNUSED_ENTITY` | warning | Entity stored in no state |
| `INVARIANT_VIOLATION` | error | Reachable transition violates a refinement or invariant (shortest trace) |
| `NOT_INDUCTIVE` | error | Transition from an invariant-satisfying bounded state violates one |
| `DEAD_OPERATION` | warning | Operation never accepted within bounds |
| `BOUNDS` | error | Fewer than two complete exploration levels |
| `LINEAGE` | error | Parent of a different profile, or output update not by the direct child |
| `TYPE` | error | SHG node kind unknown, ungrounded, or internal node with an anchor |
| `DANGLING` | error | SHG or build-graph reference to an unknown id |
| `HYPEREDGE` | error | Joint edge with fewer than three participants |
| `GRAPH` | error | SHG references and edges disagree, or a regeneration has no semantic cause |
| `BUILD_CYCLE` | error | Build graph cycle |
| `OWNERSHIP` | error | Output owned twice, different contract, missing manifest or unexpected files |
| `CACHE` | error | Reused bytes differ from a fresh lowering |
| `TRANSLATION` | error | Generated model disagrees with the reference interpreter |
| `UNIT_TEST` | error | Shipped tests failed or did not run |
| `BROWSER` | error | Rendered behaviour, retention, injection, page error or network check failed |
| `EVIDENCE` | error | Duplicate evidence |
| `RELEASE` | error | Release gate rejected the build |
| `PROVENANCE` | error | Manifest origin is not an SHG node |
| `TAMPER` | error | Output differs from manifest or approved lowering |

## 11. Limitations

Bounded verification only; one target; generic generated UI; no transition (temporal) properties beyond preconditions; information flow through removal, rejection reasons and capacity outcomes is untracked; lengths are UTF-16 code units, not graphemes; storage quota, multi-tab concurrency and manual storage edits beyond `restore` validation are out of scope.
