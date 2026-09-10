# Standalone coding-agent baseline

This is a bounded local research comparison artifact, implemented without reading or copying the AICL compiler implementation. The worker received the functional Todo brief and storage requirement change together. It read repository contributor instructions, README, accepted ADRs and migration disposition for project identity and authority boundaries. `spec/vnext.md` was unavailable at the initial read. No implementation code was obtained from those documents.

AICL was originated by Marc Johnston, NeuroSync AI Dynamics Pty Ltd. This experiment does not redefine AICL as a Todo product. Repository code and documentation licensing applies.

`persistent/index.html` is a vanilla JavaScript Todo with create, reversible completion, delete and browser localStorage restoration. `session/index.html` changes the storage adapter to sessionStorage: reload in the same tab retains tasks; a fresh independent browser context begins empty. Both variants use browser storage only and no network service. Serve these static directories from a local HTTP server so browser ES modules work; no build step is needed. No service worker/offline-install capability is claimed. Once loaded, task actions require no network communication.

The requirement change alters one line in `storage.mjs`. `index.html`, `styles.css`, `app.mjs`, and `state.mjs` are byte-identical between variants. A Node test verifies those bytes and the complete storage-file substitution.

Run `node --test benchmarks/baseline/state.test.mjs` from the repository root. All seven tests passed on the first execution: state transitions, immutable inputs, preservation of unrelated tasks, invalid input/storage rejection, exact storage selection, roundtrip restoration, propagated storage errors and variant byte preservation. Node storage mocks do not demonstrate browser storage lifecycle behavior. The parent agent runs actual shared independent browser acceptance tests and reports those separately.

## Observed effort

UTC clock samples are recorded in `measurement.json`. From 09:09:58 to 09:11:27, initial source implementation took 89 seconds, including contributor-document reading. Creating the session variant and applying the one-line change completed at 09:11:35 (8 additional seconds). State tests completed at 09:12:13, for 135 seconds through first verification. These are elapsed wall-clock observations at one-second resolution, not model compute time. Report writing and parent browser testing are outside these intervals.

There were zero implementation repair attempts and zero human interventions after dispatch. One agent coordination status message was sent before state-test completion; it did not request assistance or receive a correction. The required specification read reported one missing-file error and did not alter the baseline implementation. Token usage is unavailable and recorded as null, not estimated.

The initial deliverable contains five source files in `persistent/`. The revised deliverable contains five in `session/`, of which only `storage.mjs` differs. Supporting comparison artifacts are `state.test.mjs`, `measurement.json`, and this report. No commits, deployments, production approvals or production readiness claims are made.

## Limits of the comparison

This is one same-model delegated coding-agent run, not an independently sampled model benchmark or blinded controlled study. Knowing the session requirement at dispatch can favor a separable storage adapter; the observed 8-second change must not be generalized to unforeseen changes. Document reads expose high-level project semantics, while compiler implementation remains excluded. Browser QA is outside the worker's measured interval, so end-to-end comparisons must add the parent-run browser validation separately and use equivalent timing boundaries. Node tests are executable checks, not formal proofs. Browser storage availability, quota, concurrency between tabs, browser restart policy and external manual storage edits are outside the functional acceptance scope. sessionStorage in a newly opened tab with an opener can initially inherit storage; the specified fresh independent context avoids that ambiguity.
