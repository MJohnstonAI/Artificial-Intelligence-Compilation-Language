# AICL - Artificial Intelligence Compilation Language

AICL is an open research project for an AI-native semantic programming language designed for AI systems to express intent, constraints, capabilities, policies, proofs, workflows, and deployable artifacts.

This repository is the public research workspace for AICL. It is intended to read as a serious programming-language project rather than a generic framework, prompt library, or manifesto-only repo.

**Status:** Research prototype with a working reference compiler. Two profiles:

| Profile | Status | What it is |
| --- | --- | --- |
| `aicl.offline-todo/1` | ACCEPTED (ADR-001..008), [normative spec](spec/vnext.md) | Trust-boundary slice: signed contract → SHG → offline web app with evidence, provenance and release gate |
| `aicl.contract/2` | **PROPOSED** ([ADR-009](spec/decisions/ADR-009.md)), [language spec](spec/vnext-contract-2.md) | A typed contract language: entities, state, operations with preconditions, invariants, information-flow labels; bounded model checking with counterexamples; code generation checked by translation validation. Releases are capped at `EXPERIMENTAL` until the maintainer accepts ADR-009 |

No production readiness is claimed. Results are executed evidence under recorded conditions, not proofs.

## Quick Start

Requires Node 24 (locked: 24.14.1).

```text
npm ci
npm run setup        # installs the pinned Chromium into ./.browsers (browser checks are mandatory evidence)
npm test             # unit, conformance, spec-drift and end-to-end browser tests
npm run benchmark    # both profiles + standalone-agent baseline; writes output/benchmark/report.json

# Write or edit a contract, then let the checker find every problem at once (no approval needed):
npm run aicl -- contract check examples/contracts/service-desk/r1.icc.json
# Build an approved contract into a verified offline web app (opens as output/<id>/index.html via any static server):
npm run aicl -- contract build examples/contracts/todo/r1.icc.json
```

The profile-2 workflow is the AICL thesis in miniature: an agent drafts a contract, `contract check` returns typed diagnostics with JSON-pointer paths and shortest counterexample traces, the agent repairs it, an owner signs an approval envelope, and the compiler emits code whose behaviour is checked against an independent reference interpreter and a real browser. See [`examples/contracts/`](examples/contracts/).

## Current Status

What exists and runs (`compiler/`, `tests/`, `tools/benchmark.mjs`):

- canonical identity (RFC 8785) separate from Ed25519 approval envelopes, revision lineage and a sealed WKG snapshot
- grounding, typing, effect, retention and information-flow checks that report every diagnostic in one pass
- a symbolic semantic hypergraph (SHG) with explain, impact and semantic diff
- bounded model checking (symmetry-reduced reachability plus bounded inductiveness) with shortest counterexamples
- a code generator for a static, network-free web target; translation validation of generated code; Chromium acceptance tests derived from the reference semantics
- evidence records, a fail-closed release gate, artifact manifests, provenance, tamper detection and byte-identical incremental vs clean rebuilds

What remains research ([`docs/research/`](docs/research/)): surface syntax, multi-target materialisation, HAIG/PACT runtimes, tensor encodings, autonomous repair. The Todo and service-desk examples are compiler experiments, not the product definition; the enterprise service-resolution scenario remains the long-term demonstration.

## Project Identity

**Project:** AICL - Artificial Intelligence Compilation Language  
**Originator:** Marc Johnston  
**Organization:** NeuroSync AI Dynamics Pty Ltd  
**Location:** Cape Town, South Africa

AICL treats software construction as a semantic compilation problem. Its layered model centers on:

- kernel semantics for goals, constraints, capabilities, policies, resources, and proofs
- SHG semantics for branching, parallelism, contradiction handling, and adaptation boundaries
- WKG-backed grounding for identifiers and ontology
- workflow and skill semantics for multi-agent execution
- materialization targets for deployable artifacts

## Canonical Documents

Normative order (see [`AGENTS.md`](AGENTS.md)): accepted ADRs > versioned specification > closed schemas > conformance tests > examples > research.

1. [`AGENTS.md`](AGENTS.md) and [`AI_CONTRIBUTOR_GUIDE.md`](AI_CONTRIBUTOR_GUIDE.md) - contribution guardrails
2. [`spec/decisions/`](spec/decisions/) - accepted ADR-001..008; proposed ADR-009
3. [`spec/vnext.md`](spec/vnext.md) - normative specification of profile `aicl.offline-todo/1`
4. [`spec/vnext-contract-2.md`](spec/vnext-contract-2.md) - proposed language specification of profile `aicl.contract/2`
5. [`spec/schemas/vnext/`](spec/schemas/vnext/) - closed JSON schemas, generated from `tools/schema-source*.mjs`
6. [`docs/MIGRATION_VNEXT.md`](docs/MIGRATION_VNEXT.md) - disposition of earlier material

Background and identity: [`WHY_AICL.md`](WHY_AICL.md), [`MANIFESTO.md`](MANIFESTO.md), [`ABOUT_THE_ORIGINATOR.md`](ABOUT_THE_ORIGINATOR.md), [`SKILLS.md`](SKILLS.md).

Non-normative research and history (retained, visibly marked, never executable instructions): [`spec/programming-reference-manual.md`](spec/programming-reference-manual.md), [`spec/unified-spec-v1.0-draft.md`](spec/unified-spec-v1.0-draft.md), [`spec/working-draft.md`](spec/working-draft.md), [`spec/architecture/`](spec/architecture/), [`spec/History/AICL_Consortium_Decision_History.md`](spec/History/AICL_Consortium_Decision_History.md), [`commentary/`](commentary/), [`docs/kernel/`](docs/kernel/).

## Kernel Specification (prior research)

Superseded for vNext by the documents above; retained as design history. The earlier kernel specification lives in:

* [`docs/kernel/`](docs/kernel/)

Kernel v0.1.1 defines the current contract layer:

* SHG schema
* HAIG arbitration
* PACT agent coordination
* materializer interface
* kernel patch notes

Detailed semantic support documents live in:

* [`docs/kernel/semantic/`](docs/kernel/semantic/)

The root-level [`kernel/`](kernel/) directory is reserved for future executable kernel/compiler implementation artifacts.

## Research Tracks

Experimental frontier proposals live in:

* [`docs/research/`](docs/research/)

Research tracks are not canonical kernel law. They exist to evaluate future ideas such as SHG-TENSOR, MachineICC, neural-symbolic projection, adversarial PACT testing, meta-circular WKG grammar anchoring, and rejected proposals before any kernel adoption is considered.

## Evaluate AICL With Your AI Model

External reviewers can run an AI model against AICL using:

- [`docs/evaluation/AI_MODEL_EVALUATION_GUIDE.md`](docs/evaluation/AI_MODEL_EVALUATION_GUIDE.md)
- [`docs/evaluation/MODEL_REVIEW_PROMPT.md`](docs/evaluation/MODEL_REVIEW_PROMPT.md)
- [`docs/evaluation/STRUCTURED_FINDINGS_TEMPLATE.md`](docs/evaluation/STRUCTURED_FINDINGS_TEMPLATE.md)

Submit structured results with:

- [`.github/ISSUE_TEMPLATE/ai-model-evaluation.md`](.github/ISSUE_TEMPLATE/ai-model-evaluation.md)
- [`.github/ISSUE_TEMPLATE/contradiction-report.md`](.github/ISSUE_TEMPLATE/contradiction-report.md)
- [`.github/ISSUE_TEMPLATE/challenge-brief.md`](.github/ISSUE_TEMPLATE/challenge-brief.md)

Evaluation outputs are reviewer evidence, not canonical kernel law.

## What You Can Do Today

- Write an `aicl.contract/2` contract and run `npm run aicl -- contract check` on it; try to make the checker accept a wrong program
- Run `npm run benchmark` and challenge its numbers or its baseline comparison
- Review ADR-009 and the proposed language specification
- Review Kernel v0.1.1 in [`docs/kernel/`](docs/kernel/)
- Run your AI model against [`docs/evaluation/MODEL_REVIEW_PROMPT.md`](docs/evaluation/MODEL_REVIEW_PROMPT.md)
- Submit structured findings using the AI model evaluation issue template
- Submit contradictions using the contradiction report template
- Submit challenge briefs for ICC, SHG, proof, and materialization testing
- Review the enterprise service resolution example in [`examples/enterprise-service-resolution/`](examples/enterprise-service-resolution/)
- Propose implementation issues for the minimal reference compiler pipeline

## Public Review and Roadmap

- [`docs/PUBLIC_REVIEW_GUIDE.md`](docs/PUBLIC_REVIEW_GUIDE.md) explains how to review AICL for the first time.
- [`roadmap/README.md`](roadmap/README.md) tracks the near-term path from research specification to minimal reference implementation.

## Schemas, Commentary, and Examples

- Draft machine-readable schemas live in [`spec/schemas/`](spec/schemas/).
- WKG core semantics and registry material live under [`wkg/core/`](wkg/core/), with [`wkg/core/aicl-core-ontology-spec.md`](wkg/core/aicl-core-ontology-spec.md) as the textual companion for ontology, snapshot, and contradiction rules.
- Model commentary is organized under [`commentary/`](commentary/).
- The flagship serious example is [`examples/enterprise-service-resolution/README.md`](examples/enterprise-service-resolution/README.md).
- A secondary lightweight example brief lives at [`examples/cross-platform-app-brief/README.md`](examples/cross-platform-app-brief/README.md).

The public emphasis should remain on policy-aware, multimodal, cross-platform, agent-compatible systems rather than novelty demos.

## Repository Layout

```text
.
|-- README.md
|-- WHY_AICL.md
|-- MANIFESTO.md
|-- ABOUT_THE_ORIGINATOR.md
|-- AI_CONTRIBUTOR_GUIDE.md
|-- AGENTS.md
|-- SKILLS.md
|-- AUTHORS.md
|-- CONTRIBUTING.md
|-- GOVERNANCE.md
|-- SECURITY.md
|-- NOTICE
|-- TRADEMARK.md
|-- SPONSORSHIP_AND_RESEARCH_SUPPORT.md
|-- CITATION.cff
|-- LICENSE
|-- LICENSE-docs
|-- compiler/            reference compiler (profile 1 at top level, profile 2 in contract/), reviewed target templates
|-- tests/               unit, conformance, spec-drift and end-to-end browser tests
|-- examples/
|   |-- contracts/       aicl.contract/2 programs (todo, service desk) with snapshots and research approvals
|   `-- todo/            aicl.offline-todo/1 contracts
|-- benchmarks/baseline/ standalone coding-agent comparison artefacts
|-- registry/            closed offline capability registry (profile 1)
|-- docs/
|   |-- PUBLIC_REVIEW_GUIDE.md
|   |-- kernel/
|   |   |-- semantic/
|   |   |-- README.md
|   |   |-- SHG_SCHEMA.md
|   |   |-- HAIG_SPEC.md
|   |   |-- PACT_COORDINATION_SPEC.md
|   |   |-- MATERIALIZER_INTERFACE.md
|   |   `-- KERNEL_v0.1.1_PATCH_NOTES.md
|   |-- research/
|   |   |-- shg-tensor/
|   |   |-- machine-autonomy/
|   |   |-- neural-symbolic-bridge/
|   |   |-- pact-sandbox/
|   |   |-- meta-circularity/
|   |   `-- rejected/
|   `-- evaluation/
|-- spec/
|   |-- programming-reference-manual.md
|   |-- unified-spec-v1.0-draft.md
|   |-- working-draft.md
|   `-- schemas/
|-- commentary/
|   |-- claude/
|   |-- gemini/
|   |-- grok/
|   `-- chatgpt/
|-- examples/
|   |-- enterprise-service-resolution/
|   `-- cross-platform-app-brief/
|-- kernel/
|-- tools/
|-- wkg/
|   |-- core/
|   `-- domains/
|-- roadmap/
|   `-- README.md
`-- .github/
```

## Collaboration

- Human and AI contributors should start with [`AI_CONTRIBUTOR_GUIDE.md`](AI_CONTRIBUTOR_GUIDE.md) and [`AGENTS.md`](AGENTS.md).
- First-time public reviewers should start with [`docs/PUBLIC_REVIEW_GUIDE.md`](docs/PUBLIC_REVIEW_GUIDE.md).
- AI model evaluations should use [`.github/ISSUE_TEMPLATE/ai-model-evaluation.md`](.github/ISSUE_TEMPLATE/ai-model-evaluation.md).
- Contradictions should use [`.github/ISSUE_TEMPLATE/contradiction-report.md`](.github/ISSUE_TEMPLATE/contradiction-report.md).
- Challenge briefs should use [`.github/ISSUE_TEMPLATE/challenge-brief.md`](.github/ISSUE_TEMPLATE/challenge-brief.md).
- Language or architecture proposals should use [`.github/ISSUE_TEMPLATE/language_proposal.md`](.github/ISSUE_TEMPLATE/language_proposal.md).
- Repository and specification defects should use [`.github/ISSUE_TEMPLATE/bug_report.md`](.github/ISSUE_TEMPLATE/bug_report.md).
- Contributions should preserve origin attribution and should not collapse AICL into a generic framework repo.

## Licensing

- [`LICENSE`](LICENSE) contains the full Apache License 2.0 text for code-oriented material.
- [`LICENSE-docs`](LICENSE-docs) contains the full CC BY 4.0 legal code for documentation-oriented material.
- [`NOTICE`](NOTICE), [`AUTHORS.md`](AUTHORS.md), and [`TRADEMARK.md`](TRADEMARK.md) provide attribution and project-identity context.

The current repository priority is conceptual rigor, semantic precision, teachability, and clean public presentation.
