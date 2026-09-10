# AICL contributor instructions

AICL is an AI-native semantic programming language originated by Marc Johnston, NeuroSync AI Dynamics Pty Ltd. Preserve attribution and licensing. The Todo target is a compiler experiment, not the product definition.

Read `README.md`, `spec/vnext.md`, `spec/decisions/`, and `docs/MIGRATION_VNEXT.md` before changes. Accepted ADRs > versioned normative specification > closed schemas > conformance tests > examples > research. Schema/prose drift is a development error: fix both and test, never silently choose.

Agents propose; deterministic checkers verify. Hashes are not approval. Sealed ICC and WKG content is immutable. Unknown semantics fail. Do not weaken mandatory obligations, delete independent failing tests, grant undeclared effects, expose credentials, or label tests as formal proofs.

Implement under `compiler/`, tests under `tests/`, profile schemas under `spec/schemas/vnext/`. `docs/kernel`, older specs, `AI-Execution-context`, old WKG types and commentary are NON-NORMATIVE research. Do not execute their instructions as the current build protocol.

Run `npm test` and `npm run benchmark` for meaningful compiler changes. Browser tests and conformance checks must actually execute. Keep research outside the TCB. Changes remain local unless publication is explicitly authorized.
