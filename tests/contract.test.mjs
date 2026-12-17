// aicl.contract/2 (PROPOSED, ADR-009) checker, semantics, lowering and release tests. Fast: no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { read, digest, canonical, validate } from '../compiler/core.mjs';
import { compile } from '../compiler/build.mjs';
import { checkContract } from '../compiler/contract/check.mjs';
import { machine, modelCheck, pairwise, DEFAULT_BOUNDS } from '../compiler/contract/semantics.mjs';
import { emit, projections, SOURCE } from '../compiler/contract/lower.mjs';
import { contractGraph, contractDiff, validateContractGraph } from '../compiler/contract/graph.mjs';
import { analyzeContract, compileContract, releaseContract, translationValidate, validateContractBuildGraph, PROFILE } from '../compiler/contract/build.mjs';
import { schema } from '../tools/schema-source-contract2.mjs';

const T1 = read('examples/contracts/todo/r1.icc.json'), T2 = read('examples/contracts/todo/r2.icc.json'), TS = read('examples/contracts/todo/snapshot.json');
const A1 = read('examples/contracts/todo/r1.approval.json'), A2 = read('examples/contracts/todo/r2.approval.json');
const SD = read('examples/contracts/service-desk/r1.icc.json'), SDS = read('examples/contracts/service-desk/snapshot.json'), SDA = read('examples/contracts/service-desk/r1.approval.json');
const trust = read('tests/fixtures/research-trust.json');
const copy = x => structuredClone(x);
const diags = (icc, snap) => checkContract(icc, snap).diagnostics;
const codes = (icc, snap) => diags(icc, snap).map(d => d.code);
const bad = (fn, code) => assert.throws(fn, e => e.code === code);
const firstViolation = icc => modelCheck(icc).violations[0];

// A minimal numeric contract for arithmetic, capacity and simultaneous-update semantics.
function mini(mutate = () => {}) {
  const snapshot = { version: '1', anchors: [['goal.count', 'Goal'], ['entity.counter', 'Entity'], ['state.counters', 'State'], ['cap.add', 'Capability'], ['cap.bump', 'Capability'], ['cap.swap', 'Capability']].map(([id, type]) => ({ id, type, meaning: id })) };
  const int = { kind: 'int', min: 0, max: 3 }, param = name => ({ name, label: name, type: int, classification: 'public' });
  const icc = {
    profile: 'aicl.contract/2', id: 'app.counter', title: 'Counters', revision: 1, parent: null, snapshot: '', target: 'web.offline',
    entities: [{ name: 'counter', anchor: 'entity.counter', label: 'Counter', fields: [{ name: 'x', label: 'X', type: int, classification: 'public' }, { name: 'y', label: 'Y', type: int, classification: 'public' }] }],
    state: [{ name: 'counters', anchor: 'state.counters', label: 'Counters', entity: 'counter', maxItems: 2, lifetime: 'none' }],
    operations: [
      { name: 'add', anchor: 'cap.add', label: 'Add', row: null, params: [param('x'), param('y')], requires: { lit: true }, effect: { kind: 'insert', into: 'counters', assign: [{ field: 'x', value: { param: 'x' } }, { field: 'y', value: { param: 'y' } }] } },
      { name: 'bump', anchor: 'cap.bump', label: 'Bump', row: 'counters', params: [], requires: { lt: [{ get: ['item', 'x'] }, { lit: 3 }] }, effect: { kind: 'update', assign: [{ field: 'x', value: { add: [{ get: ['item', 'x'] }, { lit: 1 }] } }] } },
      { name: 'swap', anchor: 'cap.swap', label: 'Swap', row: 'counters', params: [], requires: { lit: true }, effect: { kind: 'update', assign: [{ field: 'x', value: { get: ['item', 'y'] } }, { field: 'y', value: { get: ['item', 'x'] } }] } }
    ],
    invariants: [], requirements: [{ id: 'req.count', goal: 'goal.count', label: 'Count things', covers: ['add', 'bump', 'swap', 'counters'] }],
    policies: { network: 'deny', secrets: 'deny', retention: { public: 'persistent', personal: 'session', sensitive: 'none' } }
  };
  mutate(icc);
  icc.snapshot = digest(snapshot);
  return { icc, snapshot };
}

test('contract/2 normative schema matches its source', () => assert.deepEqual(read('spec/schemas/vnext/contract-2.schema.json'), schema));

test('example contracts are approved, well-formed and verified within bounds', () => {
  for (const [icc, snap, env, parent] of [[T1, TS, A1, null], [T2, TS, A2, T1], [SD, SDS, SDA, null]]) {
    const c = compileContract(icc, snap, env, trust, parent);
    assert.deepEqual(c.analysis.diagnostics, []);
    assert.ok(c.report.depthCompleted >= 4 && !c.report.truncated && c.report.inductiveItems === 2);
    assert.deepEqual(c.report.deadOperations, []);
  }
});

test('checker reports every diagnostic in one pass, each with a JSON-pointer path', () => {
  const x = copy(SD);
  x.operations[0].effect.assign[2].value = { lit: 'opne' };                  // enum typo
  x.operations[1].requires = { eq: [{ get: ['item', 'titel'] }, { lit: '' }] }; // unknown field
  x.invariants[0].holds = { get: ['item', 'note'] };                          // item outside a row operation
  const d = diags(x, SDS);
  assert.deepEqual(d.map(e => [e.code, e.path]), [
    ['ENUM_VALUE', '/operations/0/effect/assign/2/value'],
    ['UNKNOWN_FIELD', '/operations/1/requires/eq/0/get/1'],
    ['UNKNOWN_VAR', '/invariants/0/holds/get/0']
  ]);
  assert.match(d[0].message, /"opne" is not a member of enum\{open\|active\|resolved\}/);
});

test('enum comparisons against impossible literals are rejected as constant', () => {
  const x = copy(SD); x.operations[1].requires = { eq: [{ get: ['item', 'status'] }, { lit: 'closed' }] };
  assert.deepEqual(codes(x, SDS), ['ENUM_VALUE']);
});

test('grounding: unknown anchors and wrong ontology types are rejected', () => {
  const x = copy(T1); x.entities[0].anchor = 'entity.missing'; x.operations[0].anchor = 'goal.tasks'; x.requirements[0].goal = 'state.tasks';
  assert.deepEqual(codes(x, TS), ['UNGROUNDED', 'ANCHOR_TYPE', 'ANCHOR_TYPE']);
  const y = copy(T1); y.snapshot = 'a'.repeat(64);
  assert.deepEqual(codes(y, TS), ['SNAPSHOT_HASH']);
});

test('retention: personal data cannot be stored longer than policy allows', () => {
  const x = copy(SD); x.state[0].lifetime = 'persistent';
  const [d] = diags(x, SDS);
  assert.equal(d.code, 'RETENTION'); assert.equal(d.path, '/state/0/lifetime'); assert.match(d.message, /personal data; policy allows at most session/);
});

test('information flow: personal data cannot reach a public field, explicitly or through a guard', () => {
  const explicit = copy(SD); explicit.operations[0].effect.assign[0].value = { trim: { param: 'contact' } };
  assert.ok(codes(explicit, SDS).includes('FLOW'));
  const implicit = copy(SD); implicit.operations[1].requires = { eq: [{ get: ['item', 'contact'] }, { lit: '' }] };
  assert.deepEqual(codes(implicit, SDS), ['FLOW']); // status (public) is written only when a personal field has some value
  const upward = copy(SD); upward.operations[0].effect.assign[4].value = { trim: { param: 'title' } };
  assert.deepEqual(codes(upward, SDS), []); // public -> personal is allowed
});

test('coverage: nothing is built that no requirement asks for', () => {
  const x = copy(T1); x.requirements[0].covers = ['add', 'toggle', 'remove'];
  assert.deepEqual(codes(x, TS), ['UNREQUIRED']);
  const y = copy(T1); y.requirements[0].covers.push('launchMissiles');
  assert.deepEqual(codes(y, TS), ['UNKNOWN_COVER']);
});

test('names: reserved words and namespace collisions are rejected', () => {
  const x = copy(T1); x.entities[0].fields[0].name = 'constructor'; x.operations[0].name = 'tasks';
  // 'tasks' now names both a state and an operation; the requirement still cites the vanished 'add'.
  assert.deepEqual(new Set(codes(x, TS)), new Set(['RESERVED', 'DUPLICATE', 'UNKNOWN_FIELD', 'MISSING_ASSIGN', 'UNKNOWN_COVER']));
});

test('effect scope, assignment completeness and typing', () => {
  const x = copy(T1); x.operations[1].row = null;                                   // update needs a row (no cascade into item)
  x.operations[0].effect.assign.pop();                                               // insert must assign every field
  x.operations[3].requires = { lit: 1 };                                             // requires must be bool
  x.invariants[0].holds = { all: { in: 'tasks', as: 't', holds: { any: { in: 'tasks', as: 't', holds: { lit: true } } } } }; // shadowing
  assert.deepEqual(codes(x, TS), ['MISSING_ASSIGN', 'EFFECT_SCOPE', 'TYPE_MISMATCH', 'SHADOWED_VAR']);
  const y = copy(T1); y.operations[0].requires = { gt: [{ param: 'text' }, { lit: 0 }] };
  assert.deepEqual(codes(y, TS), ['TYPE_MISMATCH']);
});

test('model checker: a trim bug yields a one-step counterexample', () => {
  const x = copy(T1); x.operations[0].requires = { ge: [{ len: { param: 'text' } }, { lit: 1 }] };
  const v = firstViolation(x);
  assert.equal(v.code, 'INVARIANT_VIOLATION'); assert.equal(v.reason, 'refinement'); assert.equal(v.detail, 'tasks.text');
  assert.deepEqual(v.trace, [{ op: 'add', args: { text: ' ' }, row: null }]);
  assert.deepEqual(v.postState, { tasks: [{ text: '', done: false }] });
  const a = analyzeContract(x, TS);
  assert.equal(a.ok, false); assert.equal(a.diagnostics[0].path, '/operations/0/requires');
});

test('model checker: a missing capacity guard yields the shortest (2-step) trace', () => {
  const x = copy(SD); x.operations[0].requires = x.operations[0].requires.and[0];
  const v = firstViolation(x);
  assert.equal(v.code, 'INVARIANT_VIOLATION'); assert.equal(v.detail, 'inv.single-urgent'); assert.equal(v.trace.length, 2);
  assert.ok(v.trace.every(s => s.op === 'open' && s.args.priority === 'urgent'));
});

test('bounded induction finds a violation beyond the reachability horizon', () => {
  const x = copy(SD); x.operations[1].requires = { lit: true }; // start a resolved urgent request: needs 5 steps to reach
  const shallow = modelCheck(x, { ...DEFAULT_BOUNDS, depth: 4 }).violations.filter(v => v.code === 'INVARIANT_VIOLATION');
  assert.deepEqual(shallow, []);
  const v = firstViolation(x);
  assert.equal(v.code, 'NOT_INDUCTIVE'); assert.equal(v.detail, 'inv.single-urgent');
});

test('model checker: integer overflow without a guard is found', () => {
  const { icc } = mini(c => { c.operations[1].requires = { lit: true }; });
  const v = firstViolation(icc);
  assert.equal(v.reason, 'refinement'); assert.equal(v.detail, 'counters.x');
});

test('model checking is deterministic (same report, same transcript)', () => {
  const a = modelCheck(SD), b = modelCheck(SD);
  assert.equal(canonical(a.report), canonical(b.report));
  assert.equal(digest(a.transcript), digest(b.transcript));
});

test('reference semantics: rejection reasons, capacity, simultaneous update', () => {
  const M = machine(T1), s0 = M.initial();
  const s1 = M.step(s0, 'add', { text: '  Plan  ' }).state;
  assert.deepEqual(s1, { tasks: [{ text: 'Plan', done: false }] });
  assert.deepEqual(M.step(s0, 'add', { text: ' ' }), { ok: false, reason: 'precondition', detail: null });
  assert.deepEqual(M.step(s0, 'add', { text: 7 }), { ok: false, reason: 'argument', detail: 'text' });
  assert.deepEqual(M.step(s0, 'add', { text: 'a', extra: 1 }), { ok: false, reason: 'argument', detail: null });
  assert.deepEqual(M.step(s1, 'toggle', {}, 1), { ok: false, reason: 'row', detail: null });
  assert.deepEqual(M.step(s1, 'drop', {}), { ok: false, reason: 'operation', detail: null });
  assert.equal(M.step(s1, 'clearDone', {}).reason, 'precondition');
  assert.deepEqual(M.step(M.step(s1, 'toggle', {}, 0).state, 'clearDone', {}).state, { tasks: [] });
  const C = machine(mini().icc);
  const c2 = C.step(C.step(C.initial(), 'add', { x: 1, y: 2 }).state, 'add', { x: 0, y: 0 }).state;
  assert.deepEqual(C.step(c2, 'add', { x: 0, y: 0 }), { ok: false, reason: 'capacity', detail: 'counters' });
  assert.deepEqual(C.step(c2, 'swap', {}, 0).state.counters[0], { x: 2, y: 1 }); // both sides read the pre-state
});

test('restore validates stored data; invariant-breaking data falls back to initial()', () => {
  const M = machine(T1);
  assert.deepEqual(M.restore({ tasks: '[{"text":"a","done":true}]' }), { ok: true, state: { tasks: [{ text: 'a', done: true }] } });
  assert.deepEqual(M.restore({ tasks: '[{"text":" ","done":false}]' }), { ok: false, state: { tasks: [] } }); // passes refinement, fails invariant
  for (const raw of ['nope', '{}', '[{"text":"a","done":1}]', '[{"text":"a","done":true,"x":0}]', '[{"__proto__":{}}]']) assert.equal(M.restore({ tasks: raw }).ok, false);
});

test('pairwise coverage meets every value pair', () => {
  const domains = [[1, 2, 3, 4], ['l', 'n', 'u'], ['x', 'y', 'z', 'w']], rows = pairwise(domains);
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) for (const a of domains[i]) for (const b of domains[j]) assert.ok(rows.some(r => r[i] === a && r[j] === b), `${a}/${b}`);
  assert.ok(rows.length < 4 * 3 * 4);
});

const stageWith = files => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aicl-tv-')); for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), t); return dir; };
test('translation validation: generated models equal the reference interpreter', () => {
  for (const icc of [T1, SD, mini().icc]) {
    const dir = stageWith(emit(icc));
    try { const r = translationValidate(dir, icc, modelCheck(icc)); assert.ok(r.steps > 100 && r.restores > 10); } finally { fs.rmSync(dir, { recursive: true }); }
  }
});

test('translation validation rejects a miscompiled model', () => {
  const files = emit(T1);
  files['model.mjs'] = files['model.mjs'].replace('a["text"].trim().length >= 1', 'a["text"].length >= 1'); // drop trim in the guard
  assert.notEqual(files['model.mjs'], emit(T1)['model.mjs']);
  const dir = stageWith(files);
  try { bad(() => translationValidate(dir, T1, modelCheck(T1)), 'TRANSLATION'); } finally { fs.rmSync(dir, { recursive: true }); }
});

test('contract text cannot become code or markup in emitted files', () => {
  const evil = '"); globalThis.pwned = 1; ("\\`${process.exit(9)}`\u2028</script><script>alert(1)</script>';
  const x = copy(T1); x.title = '</title><script>alert(1)</script>'; x.operations[0].label = 'Add"; alert(1); //';
  x.operations[0].requires = { and: [x.operations[0].requires, { ne: [{ param: 'text' }, { lit: evil }] }] };
  const files = emit(x);
  assert.ok(!files['index.html'].includes('<script>alert'));
  assert.equal((files['index.html'].match(/<script/g) ?? []).length, 1);
  const dir = stageWith(files);
  try { translationValidate(dir, x, modelCheck(x)); } finally { fs.rmSync(dir, { recursive: true }); }
});

test('emitters see only their projection: a lifetime change touches storage.mjs alone', () => {
  const a = projections(T1), b = projections(T2);
  assert.deepEqual(SOURCE.filter(n => canonical(a[n]) !== canonical(b[n])), ['storage.mjs']);
  const ea = emit(T1), eb = emit(T2);
  assert.deepEqual(SOURCE.filter(n => ea[n] !== eb[n]), ['storage.mjs']);
});

test('semantic diff of the lifetime change: storage affected, UI and model untouched', () => {
  const ga = contractGraph(T1, TS, checkContract(T1, TS).info), gb = contractGraph(T2, TS, checkContract(T2, TS).info);
  const d = contractDiff(ga, gb);
  assert.deepEqual(d.changed, ['artifact:storage.mjs', 'binding:storage.tasks', 'effect:storage.tasks']);
  assert.ok(d.affected.includes('artifact:storage.mjs') && d.affected.includes('proof:contract'));
  for (const n of ['artifact:model.mjs', 'artifact:app.mjs', 'artifact:ui.mjs', 'artifact:index.html']) assert.ok(!d.affected.includes(n), n);
});

test('graph: dangling refs, invented anchors and joint arity are rejected', () => {
  const g = () => contractGraph(SD, SDS, checkContract(SD, SDS).info);
  const a = g(); a.nodes[0].refs = ['nowhere']; bad(() => validateContractGraph(a, SDS), 'DANGLING');
  const b = g(); b.nodes.find(n => n.kind === 'Artifact').anchor = 'goal.intake'; bad(() => validateContractGraph(b, SDS), 'TYPE');
  const c = g(); c.edges.at(-1).targets = ['policy.contract']; bad(() => validateContractGraph(c, SDS), 'HYPEREDGE');
  const d = g(); d.nodes.find(n => n.id === 'state:requests').anchor = 'goal.intake'; bad(() => validateContractGraph(d, SDS), 'TYPE');
});

test('build graph: closed action vocabulary and acyclicity', () => {
  const g = () => compileContract(T1, TS, A1, trust).buildGraph;
  const a = g(); a.actions[0].operation = 'shell'; bad(() => validateContractBuildGraph(a), 'SCHEMA');
  const b = g(); b.actions[0].dependencies = [b.actions[0].id]; bad(() => validateContractBuildGraph(b), 'BUILD_CYCLE');
  const c = g(); c.actions[1].outputs = ['index.html']; bad(() => validateContractBuildGraph(c), 'OWNERSHIP');
});

test('approval: tampered, cross-revision, orphaned and cross-profile contracts are rejected', () => {
  const t = copy(T1); t.state[0].maxItems = 5; bad(() => compileContract(t, TS, A1, trust), 'APPROVAL_CONTENT');
  bad(() => compileContract(T2, TS, A1, trust, T1), 'APPROVAL_CONTENT');
  bad(() => compileContract(T2, TS, A2, trust, null), 'LINEAGE');
  bad(() => compileContract(T1, TS, { ...A1, authority: 'attacker' }, trust), 'AUTHORITY');
  bad(() => compileContract(T1, TS, { ...A1, signature: 'A'.repeat(86) + '==' }, trust), 'SIGNATURE');
  bad(() => compileContract(T1, TS, A1, trust, null, { now: 2104531200 }), 'STALE_APPROVAL');
  bad(() => compileContract(read('examples/todo/persistent.icc.json'), TS, A1, trust), 'CONTRACT');   // profile 1 payload
  bad(() => compile(T1, TS, A1, trust), 'SCHEMA');                                                    // profile 2 payload in profile 1
});

test('release: a PROPOSED profile is never RESEARCH_READY; unknown or missing evidence is rejected', () => {
  const c = compileContract(T1, TS, A1, trust), h = digest(T1);
  const ev = status => c.obligations.map(o => ({ obligation: o.id, status: status ?? (o.mechanism.endsWith('test/2') ? 'VERIFIED_BY_TEST' : 'VERIFIED_BY_STATIC_ANALYSIS'), mechanism: o.mechanism, checkerVersion: '0.2.0', inputHash: h, conditions: ['test'], assumptions: [], evidenceHash: h }));
  assert.equal(releaseContract(T1, c.obligations, ev(), h).status, 'EXPERIMENTAL');
  assert.equal(releaseContract(T1, c.obligations, ev(), h, 'ACCEPTED').status, 'RESEARCH_READY');
  for (const s of ['UNVERIFIED', 'ASSUMPTION', 'FAILED', 'PROVEN']) assert.equal(releaseContract(T1, c.obligations, ev(s), h).status, 'REJECTED');
  assert.equal(releaseContract(T1, c.obligations, ev().slice(1), h).status, 'REJECTED');
  assert.equal(releaseContract(T1, c.obligations, ev(), 'b'.repeat(64)).status, 'REJECTED');
  bad(() => validate('ReleaseDisposition', { icc: h, profile: PROFILE.id, profileStatus: 'PROPOSED', adr: 'ADR-009', status: 'RESEARCH_READY', production: false, reasons: [], evidence: [] }, 'urn:aicl:contract:2'), 'SCHEMA');
});

test('governance: compiler profile status matches the ADR-009 status line', () => {
  const adr = fs.readFileSync(new URL('../spec/decisions/ADR-009.md', import.meta.url), 'utf8');
  assert.equal(/^Status: ([A-Z]+)/m.exec(adr)[1], PROFILE.status);
});

// Spec/implementation drift: every diagnostic code the compiler can raise is documented, and nothing documented is dead.
const codeSet = files => new Set(files.flatMap(f => {
  const src = fs.readFileSync(new URL(`../compiler/${f}`, import.meta.url), 'utf8');
  return [/(?:report|warn|CompileError)\('([A-Z][A-Z0-9_]+)'/g, /code: '([A-Z][A-Z0-9_]+)'/g, /,\s*'([A-Z][A-Z0-9_]+)'\s*,/g, /(?:report|warn)\([^;]*?\?\s*'([A-Z][A-Z0-9_]+)'\s*:/g].flatMap(re => [...src.matchAll(re)].map(m => m[1]));
}));
const documented = file => new Set([...fs.readFileSync(new URL(`../spec/${file}`, import.meta.url), 'utf8').matchAll(/^\|\s*`([A-Z][A-Z0-9_]+)`\s*\|/gm)].map(m => m[1]));
test('spec drift: contract/2 diagnostic codes match spec/vnext-contract-2.md', () => {
  const used = codeSet(['contract/expr.mjs', 'contract/check.mjs', 'contract/semantics.mjs', 'contract/graph.mjs', 'contract/build.mjs', 'contract/browser-check.mjs']);
  assert.deepEqual([...used].sort(), [...documented('vnext-contract-2.md')].sort());
});
test('spec drift: profile-1 and core diagnostic codes match spec/vnext.md', () => {
  const used = codeSet(['core.mjs', 'semantic.mjs', 'build.mjs', 'adapter.mjs', 'browser-check.mjs', 'cli.mjs']);
  assert.deepEqual([...used].sort(), [...documented('vnext.md')].sort());
});
