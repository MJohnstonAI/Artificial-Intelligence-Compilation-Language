// aicl.contract/2 pipeline (PROPOSED, ADR-009). Release disposition is capped at EXPERIMENTAL until the
// profile is accepted; acceptance changes PROFILE.status here and the ADR status line together (drift-tested).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { validate, check, digest, bytesHash, canonical, verifyApprovalCore, schemaErrors, contractSchema, CompileError } from '../core.mjs';
import { safeOutput, safeFile, walk, toolchainIdentity } from '../build.mjs';
import { checkContract, summarize } from './check.mjs';
import { modelCheck, machine, scenario as makeScenario, DEFAULT_BOUNDS } from './semantics.mjs';
import { contractGraph, contractDiff } from './graph.mjs';
import { emit, projections, SOURCE } from './lower.mjs';
import { contractBrowserCheck } from './browser-check.mjs';

export const PROFILE = Object.freeze({ id: 'aicl.contract/2', status: 'PROPOSED', adr: 'ADR-009', checkerVersion: '0.2.0', adapter: 'offline-web/2' });
const S2 = 'urn:aicl:contract:2';
const json = x => JSON.stringify(x, null, 2) + '\n';
const sandboxEnv = () => ({ SystemRoot: process.env.SystemRoot, PATH: process.env.PATH });

/**
 * Proposal check: everything that does not need approval. Agents iterate on this; owners approve the result.
 * Returns all diagnostics at once, each with a JSON-pointer path and, for behaviour, a counterexample.
 */
export function analyzeContract(icc, snapshot, bounds = DEFAULT_BOUNDS) {
  const { diagnostics, info } = checkContract(icc, snapshot);
  if (diagnostics.some(d => d.severity === 'error')) return { ok: false, diagnostics, info, modelCheck: null };
  const mc = modelCheck(icc, bounds);
  for (const v of mc.violations) {
    const index = icc.operations.findIndex(o => o.name === v.operation);
    const what = v.reason === 'invariant' ? `invariant ${v.detail}` : `field refinement ${v.detail}`;
    diagnostics.push({
      severity: 'error', code: v.code, path: `/operations/${index}/requires`,
      message: v.code === 'INVARIANT_VIOLATION'
        ? `${v.operation} can violate ${what}: reachable in ${v.trace.length} step(s)`
        : `${v.operation} does not preserve ${what} from a state that satisfies every invariant`,
      hint: v.code === 'INVARIANT_VIOLATION' ? `strengthen the precondition of ${v.operation}` : `strengthen the precondition of ${v.operation}, or add an invariant that excludes the pre-state if it is unreachable`,
      trace: v.trace, preState: v.preState, postState: v.postState
    });
  }
  for (const name of mc.report.deadOperations) diagnostics.push({ severity: 'warning', code: 'DEAD_OPERATION', path: `/operations/${icc.operations.findIndex(o => o.name === name)}`, message: `${name} never succeeded within the explored bounds` });
  if (mc.report.depthCompleted < 2) diagnostics.push({ severity: 'error', code: 'BOUNDS', path: '/', message: `only depth ${mc.report.depthCompleted} explored completely; at least 2 is required` });
  return { ok: !diagnostics.some(d => d.severity === 'error'), diagnostics, info, modelCheck: mc };
}

export function compileContract(icc, snapshot, envelope, trust, parent = null, { now, bounds = DEFAULT_BOUNDS } = {}) {
  const shape = schemaErrors('ICC', icc, S2).map(e => ({ severity: 'error', code: 'SCHEMA', path: e.path, message: e.message }));
  if (shape.length) throw new CompileError('CONTRACT', summarize(shape), shape);
  verifyApprovalCore(icc, snapshot, envelope, trust, now, parent);
  if (parent) check(parent.profile === PROFILE.id, 'LINEAGE', 'parent must use the same profile');
  const analysis = analyzeContract(icc, snapshot, bounds);
  const errors = analysis.diagnostics.filter(d => d.severity === 'error');
  if (errors.length) throw new CompileError('CONTRACT', summarize(errors), analysis.diagnostics);
  const graph = contractGraph(icc, snapshot, analysis.info);
  const { toolchain, compiler } = toolchainIdentity();
  const inputs = { compiler, schema: digest(contractSchema), toolchain: digest(toolchain) };
  const proj = projections(icc);
  const buildGraph = { version: '2', actions: [
    ...SOURCE.map(name => ({ id: `emit.${name}`, operation: 'emit', inputs: [`artifact:${name}`], dependencies: [], outputs: [name], key: digest({ name, projection: proj[name], inputs }) })),
    { id: 'check.translation', operation: 'differential-test', inputs: ['artifact:model.mjs'], dependencies: ['emit.model.mjs'], outputs: [], key: digest({ inputs, model: proj['model.mjs'], bounds, kind: 'translation' }) },
    { id: 'check.node', operation: 'node-test', inputs: ['artifact:model.test.mjs'], dependencies: ['emit.model.mjs', 'emit.model.test.mjs'], outputs: [], key: digest({ inputs, model: proj['model.mjs'], kind: 'node' }) },
    { id: 'check.browser', operation: 'browser-test', inputs: SOURCE.map(n => `artifact:${n}`), dependencies: SOURCE.map(n => `emit.${n}`), outputs: [], key: digest({ inputs, icc: digest(icc), kind: 'browser' }) }
  ] };
  validateContractBuildGraph(buildGraph);
  const assumptions = ['Reviewed compiler, offline-web/2 adapter, Node and Chromium are trusted', 'Only constructs of aicl.contract/2 are accepted; no arbitrary code, network or secret access is expressible'];
  const obligations = [
    ['contract', 'contract-check/2', 'Contract is schema-valid, grounded in the sealed snapshot, well-typed, fully covered by requirements, within the retention policy and free of disallowed explicit or guard-implicit information flow', ['policy.contract']],
    ['invariants', 'bounded-model-check/2', 'Within the reported bounds no accepted transition can violate a field refinement or invariant (reachability with shortest counterexamples, plus bounded inductiveness)', icc.invariants.length ? icc.invariants.map(i => `invariant:${i.id}`) : ['policy.contract']],
    ['source', 'owned-template/2', 'Runtime template files equal the reviewed offline-web/2 templates and every file equals a fresh full lowering', ['artifact:ui.mjs', 'artifact:style.css']],
    ['translation', 'differential-test/2', 'Generated model.mjs returns exactly the reference interpreter result on every sampled transition and stored-data case', ['test:translation']],
    ['unit', 'node-test/2', 'Shipped regression tests pass against the generated model', ['artifact:model.test.mjs']],
    ['browser', 'browser-test/2', 'The rendered UI follows the reference semantics through the acceptance scenario, reload and fresh session, purges stale retention copies, renders text as text and cannot reach the network', ['test:browser']]
  ].map(([id, mechanism, proposition, subjects]) => validate('ProofObligation', { id: `proof:${id}`, proposition, subjects, mandatory: true, mechanism, model: PROFILE.adapter, assumptions }, S2));
  const report = validate('ModelCheckReport', { contract: digest(icc), ...analysis.modelCheck.report }, S2);
  return { icc, snapshot, envelope, parent, analysis, graph, inputs, toolchain, buildGraph, obligations, report, scenario: makeScenario(icc) };
}

export function validateContractBuildGraph(graph) {
  validate('BuildGraph', graph, S2);
  const map = new Map(graph.actions.map(a => [a.id, a])), outputs = new Set(), done = new Set(), active = new Set();
  check(map.size === graph.actions.length, 'DUPLICATE', 'actions');
  const visit = id => { check(map.has(id), 'DANGLING', id); check(!active.has(id), 'BUILD_CYCLE', id); if (done.has(id)) return; active.add(id); map.get(id).dependencies.forEach(visit); active.delete(id); done.add(id); };
  for (const a of graph.actions) { for (const p of a.outputs) { safeFile('', p); check(!outputs.has(p), 'OWNERSHIP', p); outputs.add(p); } visit(a.id); }
  return true;
}

// Translation validation: replay the model checker's transitions on the generated module in a read-only Node sandbox.
export function translationValidate(stage, icc, mc) {
  const M = machine(icc);
  const input = JSON.stringify({ steps: mc.transcript.map(t => [t.state, t.op, t.args, t.row]), restores: mc.restoreCorpus });
  const harness = "const { step, restore } = await import('./model.mjs'); let s = ''; for await (const c of process.stdin) s += c; const t = JSON.parse(s); process.stdout.write(JSON.stringify({ steps: t.steps.map(([st, op, a, row]) => step(st, op, a, row)), restores: t.restores.map(p => restore(p)) }));";
  const run = spawnSync(process.execPath, ['--permission', `--allow-fs-read=${stage}`, '--input-type=module', '--eval', harness], { input, encoding: 'utf8', timeout: 60000, cwd: stage, env: sandboxEnv(), maxBuffer: 512 * 1024 * 1024 });
  check(run.status === 0, 'TRANSLATION', `harness failed: ${run.stderr}`);
  const out = JSON.parse(run.stdout);
  check(out.steps.length === mc.transcript.length && out.restores.length === mc.restoreCorpus.length, 'TRANSLATION', 'result count mismatch');
  mc.transcript.forEach((t, i) => {
    if (canonical(out.steps[i]) !== canonical(t.expect)) throw new CompileError('TRANSLATION', `generated model disagrees with reference on ${t.op}(${JSON.stringify(t.args)}, row ${t.row}): expected ${JSON.stringify(t.expect)}, got ${JSON.stringify(out.steps[i])}`);
  });
  mc.restoreCorpus.forEach((parts, i) => {
    const expected = M.restore(parts);
    if (canonical(out.restores[i]) !== canonical(expected)) throw new CompileError('TRANSLATION', `generated restore disagrees with reference on ${JSON.stringify(parts)}`);
  });
  return { steps: mc.transcript.length, restores: mc.restoreCorpus.length };
}

function runShippedTests(stage) {
  const unit = spawnSync(process.execPath, ['--permission', `--allow-fs-read=${stage}`, '--input-type=module', '--eval', "await import('./model.test.mjs');"], { encoding: 'utf8', timeout: 30000, cwd: stage, env: sandboxEnv() });
  const count = re => Number((unit.stdout.match(re) ?? [])[1] ?? NaN);
  const pass = count(/(?:ℹ|#) pass (\d+)/), fail = count(/(?:ℹ|#) fail (\d+)/);
  check(unit.status === 0 && fail === 0 && pass > 0, 'UNIT_TEST', `${unit.stdout}\n${unit.stderr}`);
  return { pass, output: unit.stdout };
}

export function releaseContract(icc, obligations, evidence, inputHash, profileStatus = PROFILE.status) {
  for (const e of evidence) validate('EvidenceRecord', e, S2);
  check(new Set(evidence.map(e => e.obligation)).size === evidence.length, 'EVIDENCE', 'duplicate evidence');
  const unsatisfied = obligations.filter(o => {
    const e = evidence.find(x => x.obligation === o.id);
    const expected = o.mechanism.endsWith('test/2') ? 'VERIFIED_BY_TEST' : 'VERIFIED_BY_STATIC_ANALYSIS';
    return !e || e.status !== expected || e.mechanism !== o.mechanism || e.inputHash !== inputHash;
  }).map(o => `Unsatisfied ${o.id}`);
  const status = unsatisfied.length ? 'REJECTED' : profileStatus === 'ACCEPTED' ? 'RESEARCH_READY' : 'EXPERIMENTAL';
  const reasons = status === 'EXPERIMENTAL' ? [`Profile ${PROFILE.id} is ${profileStatus} under ${PROFILE.adr}; maintainer acceptance is required before RESEARCH_READY`] : unsatisfied;
  return validate('ReleaseDisposition', { icc: digest(icc), profile: PROFILE.id, profileStatus, adr: PROFILE.adr, status, production: false, reasons, evidence }, S2);
}

const METADATA = ['artifact-manifest.json', 'provenance.json', 'release.json'];
export function verifyContractOutput(dir, trust) {
  safeOutput(dir);
  const actual = walk(dir).map(p => path.relative(dir, p).replaceAll('\\', '/'));
  check(actual.includes('artifact-manifest.json'), 'OWNERSHIP', 'existing output has no manifest');
  const load = p => JSON.parse(fs.readFileSync(safeFile(dir, p), 'utf8'));
  const manifest = validate('ArtifactManifest', load('artifact-manifest.json'), S2);
  check(actual.sort().join() === [...manifest.files.map(f => f.path), ...METADATA].sort().join(), 'OWNERSHIP', 'unexpected or missing generated file');
  for (const f of manifest.files) check(bytesHash(fs.readFileSync(safeFile(dir, f.path))) === f.hash, 'TAMPER', f.path);
  const prev = compileContract(load('icc.json'), load('snapshot.json'), load('approval.json'), trust, load('parent.json'));
  // Never trust a manifest rewritten alongside source: reconstruct the approved lowering and compare bytes.
  for (const [p, text] of Object.entries(emit(prev.icc))) check(fs.readFileSync(safeFile(dir, p), 'utf8') === text, 'TAMPER', p);
  check(manifest.icc === digest(prev.icc), 'TAMPER', 'manifest contract');
  const provenance = validate('ProvenanceManifest', load('provenance.json'), S2);
  check(provenance.artifacts === digest(manifest) && provenance.icc === digest(prev.icc), 'TAMPER', 'provenance manifest hash');
  return { ...prev, provenance, manifest, buildGraph: validate('BuildGraph', load('build-graph.json'), S2) };
}

export async function buildContract({ icc, snapshot, envelope, trust, parent = null, out, bounds = DEFAULT_BOUNDS, screenshot = null }) {
  const start = performance.now();
  out = safeOutput(out);
  const compiled = compileContract(icc, snapshot, envelope, trust, parent, { bounds });
  const previous = fs.existsSync(out) ? verifyContractOutput(out, trust) : null;
  if (previous && digest(previous.icc) !== digest(icc)) {
    check(icc.id === previous.icc.id, 'OWNERSHIP', 'output belongs to a different contract');
    check(icc.parent === digest(previous.icc), 'LINEAGE', 'existing output can only be updated by its direct approved child revision');
  }
  const diff = previous ? contractDiff(previous.graph, compiled.graph) : null;
  const priorKeys = new Map(previous?.buildGraph.actions.map(a => [a.id, a.key]) ?? []);
  const regenerated = compiled.buildGraph.actions.filter(a => a.operation === 'emit' && priorKeys.get(a.id) !== a.key).flatMap(a => a.outputs);
  // Same compiler and toolchain: every regenerated file must be explained by a semantic change in the SHG.
  const sameTools = previous && ['compiler', 'schema', 'toolchain'].every(k => previous.provenance[k] === compiled.inputs[k]);
  if (sameTools) for (const name of regenerated) check(diff.affected.includes(`artifact:${name}`) || diff.added.includes(`artifact:${name}`), 'GRAPH', `${name} regenerated without a semantic cause in the SHG`);
  const generated = emit(icc, regenerated);
  const stage = safeOutput(`${out}.stage-${process.pid}-${Date.now()}`);
  fs.mkdirSync(stage, { recursive: true });
  const files = {};
  for (const name of SOURCE) files[name] = generated[name] ?? fs.readFileSync(safeFile(out, name), 'utf8');
  const fresh = emit(icc); // reused bytes must equal a fresh full lowering (benchmark also compares clean builds)
  for (const name of SOURCE) check(files[name] === fresh[name], 'CACHE', `fresh lowering mismatch for ${name}`);
  const sourceHash = digest(Object.entries(files).map(([p, text]) => ({ path: p, hash: bytesHash(text) })));
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(safeFile(stage, name), text);

  const translation = translationValidate(stage, icc, compiled.analysis.modelCheck);
  const unit = runShippedTests(stage);
  const ui = await contractBrowserCheck(stage, icc, compiled.scenario, { screenshot });
  const inputHash = digest({ icc: digest(icc), ...compiled.inputs, sourceHash, modelCheck: digest(compiled.report) });
  const r = compiled.report, info = compiled.analysis.info;
  const conditions = {
    contract: ['Ajv 2020-12 closed schema urn:aicl:contract:2', `${icc.entities.length} entities, ${icc.state.length} states, ${icc.operations.length} operations, ${icc.invariants.length} invariants grounded in the sealed snapshot`, `${info.flows.length} assignment flows and ${info.retention.length} retention decisions checked`],
    invariants: [
      `reachability: depth ${r.depthCompleted}/${r.maxDepth} complete${r.fixpoint ? ' (fixpoint: whole scoped space)' : ''}, at most ${r.scopeItems} items per collection, ${r.states} symmetry-reduced states, ${r.transitions} transitions`,
      `induction: ${r.inductiveStates} invariant-satisfying states with at most ${r.inductiveItems} items per collection, ${r.inductiveTransitions} transitions`,
      `arguments: ${r.partialArguments.length ? `pairwise coverage for ${r.partialArguments.join(', ')}; full product elsewhere` : 'full product of small-scope domains'}`,
      'Small-scope bounded result over finite value domains; not a proof for unbounded state'
    ],
    source: ['Exact byte equality with reviewed offline-web/2 runtime templates and with a fresh full lowering'],
    translation: [`${translation.steps} transitions and ${translation.restores} stored-data cases: generated model.mjs equals the reference interpreter (canonical JSON)`, 'Node permission mode, read-only staging directory'],
    unit: [`${unit.pass} shipped node:test cases passed; Node permission mode, read-only staging directory`],
    browser: [`Chromium ${ui.browser}; ${ui.checks.join(', ')}; ${ui.steps} scenario steps; loopback static server; fresh isolated browser contexts`]
  };
  const evidence = compiled.obligations.map(o => {
    const kind = o.id.split(':')[1];
    const status = r.depthCompleted < 2 && kind === 'invariants' ? 'UNVERIFIED' : o.mechanism.endsWith('test/2') ? 'VERIFIED_BY_TEST' : 'VERIFIED_BY_STATIC_ANALYSIS';
    return validate('EvidenceRecord', { obligation: o.id, status, mechanism: o.mechanism, checkerVersion: PROFILE.checkerVersion, inputHash, conditions: conditions[kind], assumptions: o.assumptions, evidenceHash: digest({ obligation: o.id, inputHash, conditions: conditions[kind], result: status }) }, S2);
  });
  const release = releaseContract(icc, compiled.obligations, evidence, inputHash);
  check(release.status !== 'REJECTED', 'RELEASE', release.reasons.join('; '));
  const metadata = {
    'icc.json': icc, 'snapshot.json': snapshot, 'approval.json': envelope, 'parent.json': parent,
    'shg.json': compiled.graph, 'model-check.json': compiled.report, 'obligations.json': compiled.obligations, 'evidence.json': evidence,
    'build-graph.json': compiled.buildGraph, 'toolchain-lock.json': compiled.toolchain,
    'policy-report.json': { network: 'deny: no network construct exists in aicl.contract/2; CSP connect-src none; executed browser probe', secrets: 'deny: no secret construct exists', effects: info.effects, retention: info.retention, flows: info.flows, bindings: icc.state.map(s => ({ state: s.name, lifetime: s.lifetime, mechanism: { persistent: 'localStorage', session: 'sessionStorage', none: 'memory' }[s.lifetime] })) },
    'security-report.json': { production: false, arbitraryCodeAccepted: false, secretRefs: [], limitations: ['Information flow covers explicit assignments and requires guards; flows through removal, rejection and capacity outcomes are not tracked', 'Bounded model checking explores small scopes and finite value domains; it is not a proof', 'Compiler host is not a hermetic OS sandbox', 'Fixture authority is public and research-only'] }
  };
  for (const [name, x] of Object.entries(metadata)) files[name] = json(x);
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(safeFile(stage, name), text);
  const manifest = validate('ArtifactManifest', { version: '1', icc: digest(icc), files: Object.entries(files).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([name, text]) => ({ path: name, hash: bytesHash(text), action: SOURCE.includes(name) ? `emit.${name}` : 'compiler.metadata', origins: [SOURCE.includes(name) ? `artifact:${name}` : 'icc'] })) }, S2);
  check(manifest.files.every(f => f.origins.every(id => compiled.graph.nodes.some(n => n.id === id))), 'PROVENANCE', 'missing origin');
  const provenance = validate('ProvenanceManifest', { version: '2', profile: PROFILE.id, icc: digest(icc), snapshot: icc.snapshot, shg: digest(compiled.graph), modelCheck: digest(compiled.report), ...compiled.inputs, artifacts: digest(manifest), approval: digest(envelope) }, S2);
  for (const [name, x] of Object.entries({ 'artifact-manifest.json': manifest, 'provenance.json': provenance, 'release.json': release })) fs.writeFileSync(safeFile(stage, name), json(x));
  // Promote only after every check. The previous tree is retained as a rollback snapshot.
  let backup = null;
  if (previous) { backup = safeOutput(`${out}.previous-${Date.now()}`); fs.renameSync(out, backup); }
  try { fs.renameSync(stage, out); } catch (error) { if (backup) fs.renameSync(backup, out); throw error; }
  return {
    out, profile: PROFILE.id, release: release.status, reasons: release.reasons, regenerated, sourceFiles: SOURCE.length,
    elapsedMs: performance.now() - start, sourceHash, artifactHash: digest(manifest), modelCheck: compiled.report,
    translation, unitTests: unit.pass, browser: ui, backup, diff, compilerAgentCalls: 0, compilerTokens: 0
  };
}
