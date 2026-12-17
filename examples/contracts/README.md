# `aicl.contract/2` example programs

Status: examples for the **PROPOSED** profile `aicl.contract/2` ([ADR-009](../../spec/decisions/ADR-009.md), [language specification](../../spec/vnext-contract-2.md)). Builds are released as `EXPERIMENTAL` until ADR-009 is accepted. Approvals here use the public research fixture authority and can never authorise production.

| Program | What it exercises |
| --- | --- |
| [`todo/`](todo/) | The profile-1 todo intent restated as a program: insert/update/remove/removeWhere, a quantifier guard, trimmed-text invariants. `r2` is an approved child revision that changes only the storage lifetime (persistent → session). |
| [`service-desk/`](service-desk/) | A status workflow (open → active → resolved), enums, a resolution-note invariant, an urgent-capacity invariant guarded by `count`, personal contact data that the retention policy keeps session-only. |

Both compile through the same, unchanged compiler. Each directory holds the sealed WKG `snapshot.json`, contracts `r<N>.icc.json` and approval envelopes `r<N>.approval.json`.

## The loop

```text
draft contract ──► npm run aicl -- contract check <file>   (no approval needed; all diagnostics at once)
      ▲                         │
      └──── repair ◄── diagnostics with JSON-pointer paths, hints, shortest counterexample traces
                                │ VALID
                                ▼
owner seals + approves ──► npm run aicl -- contract build <file> [output/...]
                                │
             model check ─ code generation ─ translation validation ─ shipped tests ─ Chromium acceptance
                                │
                                ▼
                 output/<id>/  (app + evidence + provenance + release.json)
```

## Try it: find a bug the checker will catch

In `todo/r1.icc.json`, change the `add` precondition so it no longer trims before measuring:

```json
"requires": { "ge": [ { "len": { "param": "text" } }, { "lit": 1 } ] }
```

`npm run aicl -- contract check examples/contracts/todo/r1.icc.json` then reports (abridged):

```json
{
  "severity": "error", "code": "INVARIANT_VIOLATION", "path": "/operations/0/requires",
  "message": "add can violate field refinement tasks.text: reachable in 1 step(s)",
  "hint": "strengthen the precondition of add",
  "trace": [ { "op": "add", "args": { "text": " " }, "row": null } ],
  "postState": { "tasks": [ { "text": "", "done": false } ] }
}
```

A single space passes `len ≥ 1`, then `trim` stores an empty string, which the field type forbids. The fix is the original precondition. Restore the file afterwards (`git checkout examples/contracts/todo/r1.icc.json`); an edited contract no longer matches its approval, and `contract build` will refuse it with `APPROVAL_CONTENT` until it is resealed.

Other things the checker rejects, each with a located diagnostic: a misspelled enum literal (`"opne"`), personal data assigned to a public field or used in the guard of a public write (`FLOW`), storing personal data longer than the retention policy allows (`RETENTION`), an operation no requirement asks for (`UNREQUIRED`), and an anchor missing from the sealed snapshot (`UNGROUNDED`).

## Sealing a new revision (development only)

```text
cp examples/contracts/todo/r2.icc.json examples/contracts/todo/r3.icc.json   # then edit r3
npm run aicl -- contract check examples/contracts/todo/r3.icc.json
node tools/seal-research-contract.mjs examples/contracts/todo/r3.icc.json    # fixes snapshot + parent digests, signs
npm run aicl -- contract build examples/contracts/todo/r3.icc.json output/app.todo
```

An existing output can only be advanced by its direct approved child revision; the build regenerates only files whose projection changed and proves the change is explained by the semantic graph.
