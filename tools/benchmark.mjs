// Executed benchmark for both compiler profiles and the standalone coding-agent baseline.
// Every number below is measured in this run; nothing is estimated. Writes output/benchmark/report.json.
// Limits: one machine, one run, wall-clock timings; not a controlled or blinded study (see benchmarks/baseline/README.md).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { read, digest } from '../compiler/core.mjs';
import { build, walk } from '../compiler/build.mjs';
import { browserCheck } from '../compiler/browser-check.mjs';
import { buildContract, analyzeContract } from '../compiler/contract/build.mjs';
import { emit } from '../compiler/contract/lower.mjs';

const OUT = 'output/benchmark';
fs.rmSync(OUT, { recursive: true, force: true });
const trust = read('tests/fixtures/research-trust.json');
const tree = dir => Object.fromEntries(walk(dir).map(p => [path.relative(dir, p).replaceAll('\\', '/'), fs.readFileSync(p)]));
const sameTree = (a, b) => { const x = tree(a), y = tree(b); const names = [...new Set([...Object.keys(x), ...Object.keys(y)])]; return { identical: names.every(n => x[n] && y[n] && x[n].equals(y[n])), files: names.length, differing: names.filter(n => !(x[n] && y[n] && x[n].equals(y[n]))) }; };
const lines = text => text.split('\n').filter(l => l.trim()).length;
const timed = async fn => { const t = performance.now(); const result = await fn(); return [result, Math.round(performance.now() - t)]; };
const report = { generatedAt: null, environment: {}, profile1: {}, contract2: {}, baseline: {}, mutation: {}, notes: [] };
const log = (...a) => console.error(...a);

// Environment and toolchain lock conformance.
const engines = JSON.parse(fs.readFileSync('package.json', 'utf8')).engines.node;
report.environment = { node: process.version, requiredNode: engines, nodeMatchesLock: process.version === `v${engines}`, platform: process.platform, arch: process.arch, lockfile: digest(read('package-lock.json')) };
if (!report.environment.nodeMatchesLock) report.notes.push(`Node ${process.version} differs from the locked ${engines}; provenance records the actual version and reproducibility is claimed only within this run.`);

// ---- Profile 1: aicl.offline-todo/1 (accepted) ----
log('profile 1 ...');
{
  const b = mode => ({ icc: read(`examples/todo/${mode}.icc.json`), snapshot: read('examples/todo/snapshot.json'), envelope: read(`examples/todo/${mode}.approval.json`), trust, parent: mode === 'session' ? read('examples/todo/persistent.icc.json') : null });
  const s = b('session'), patch = { base: digest(s.parent), next: digest(s.icc), parent: digest(s.parent), allowedChanges: 'storage-lifetime-only', observation: 'Approved storage lifetime change' };
  const [p, pMs] = await timed(() => build({ ...b('persistent'), out: `${OUT}/p1/inc` }));
  const [inc, incMs] = await timed(() => build({ ...s, out: `${OUT}/p1/inc`, patch }));
  const [, cleanMs] = await timed(() => build({ ...s, out: `${OUT}/p1/clean` }));
  await build({ ...s, out: `${OUT}/p1/clean-again` });
  report.profile1 = {
    release: [p.release, inc.release], cleanBuildMs: pMs, incrementalBuildMs: incMs, cleanSessionBuildMs: cleanMs,
    sourceFiles: p.sourceFiles, regeneratedOnLifetimeChange: inc.regenerated,
    incrementalEqualsClean: sameTree(`${OUT}/p1/inc`, `${OUT}/p1/clean`), cleanBuildsReproduce: sameTree(`${OUT}/p1/clean`, `${OUT}/p1/clean-again`),
    browserChecks: inc.browser.checks, compilerAgentCalls: 0, compilerTokens: 0
  };
}

// ---- Profile 2: aicl.contract/2 (PROPOSED, ADR-009) ----
log('contract/2 ...');
{
  const c = (app, rev, parent = null) => ({ icc: read(`examples/contracts/${app}/r${rev}.icc.json`), snapshot: read(`examples/contracts/${app}/snapshot.json`), envelope: read(`examples/contracts/${app}/r${rev}.approval.json`), trust, parent });
  const r1icc = read('examples/contracts/todo/r1.icc.json');
  const [t1, t1Ms] = await timed(() => buildContract({ ...c('todo', 1), out: `${OUT}/c2/todo-inc`, screenshot: `${OUT}/screenshots/todo.png` }));
  const [t2, t2Ms] = await timed(() => buildContract({ ...c('todo', 2, r1icc), out: `${OUT}/c2/todo-inc` }));
  const [, cleanMs] = await timed(() => buildContract({ ...c('todo', 2, r1icc), out: `${OUT}/c2/todo-clean` }));
  await buildContract({ ...c('todo', 2, r1icc), out: `${OUT}/c2/todo-clean-again` });
  const [sd, sdMs] = await timed(() => buildContract({ ...c('service-desk', 1), out: `${OUT}/c2/service-desk`, screenshot: `${OUT}/screenshots/service-desk.png` }));
  const size = app => {
    const icc = read(`examples/contracts/${app}/r1.icc.json`), files = emit(icc);
    const generated = Object.entries(files).filter(([n]) => !['ui.mjs', 'style.css'].includes(n));
    return { contractLines: lines(fs.readFileSync(`examples/contracts/${app}/r1.icc.json`, 'utf8')), generatedLines: generated.reduce((n, [, t]) => n + lines(t), 0), sharedRuntimeLines: lines(files['ui.mjs']) + lines(files['style.css']) };
  };
  const summary = (r, ms) => ({ release: r.release, buildMs: ms, regenerated: r.regenerated, modelCheck: { depthCompleted: r.modelCheck.depthCompleted, states: r.modelCheck.states, transitions: r.modelCheck.transitions, inductiveStates: r.modelCheck.inductiveStates, partialArguments: r.modelCheck.partialArguments }, translation: r.translation, unitTests: r.unitTests, browserChecks: r.browser.checks });
  report.contract2 = {
    todo: { initial: summary(t1, t1Ms), lifetimeRevision: { ...summary(t2, t2Ms), semanticDiff: { changed: t2.diff.changed, affected: t2.diff.affected } }, cleanSessionBuildMs: cleanMs, incrementalEqualsClean: sameTree(`${OUT}/c2/todo-inc`, `${OUT}/c2/todo-clean`), cleanBuildsReproduce: sameTree(`${OUT}/c2/todo-clean`, `${OUT}/c2/todo-clean-again`), size: size('todo') },
    serviceDesk: { ...summary(sd, sdMs), size: size('service-desk') },
    compilerAgentCalls: 0, compilerTokens: 0
  };
}

// ---- Seeded-defect (mutation) experiment: does the checker reject weakened contracts? ----
log('mutation experiment ...');
{
  const mutants = (icc, snapshot) => {
    const out = [];
    icc.operations.forEach((o, i) => {
      const conj = o.requires.and ?? [o.requires];
      if (JSON.stringify(o.requires) !== '{"lit":true}') conj.forEach((_, j) => {
        const m = structuredClone(icc), rest = conj.filter((_, k) => k !== j);
        m.operations[i].requires = rest.length === 0 ? { lit: true } : rest.length === 1 ? rest[0] : { and: rest };
        out.push([`${o.name}: drop precondition conjunct ${j}`, m]);
      });
      (o.effect.assign ?? []).forEach((a, j) => {
        if (!a.value.trim) return;
        const m = structuredClone(icc); m.operations[i].effect.assign[j].value = a.value.trim;
        out.push([`${o.name}: store ${a.field} untrimmed`, m]);
      });
    });
    return out.map(([name, m]) => {
      const r = analyzeContract(m, snapshot), d = r.diagnostics.find(x => x.severity === 'error');
      return { mutant: name, caught: !!d, by: d ? `${d.code}${d.trace ? ` (trace ${d.trace.length})` : ''}` : null };
    });
  };
  for (const app of ['todo', 'service-desk']) {
    const results = mutants(read(`examples/contracts/${app}/r1.icc.json`), read(`examples/contracts/${app}/snapshot.json`));
    report.mutation[app] = { mutants: results.length, caught: results.filter(r => r.caught).length, results };
  }
  report.notes.push('Mutation survivors are not automatically misses: a weakened precondition that violates no stated invariant is behaviour the contract permits. Each survivor needs human review; a real miss means an invariant is missing or the bounds are too small.');
}

// ---- Standalone coding-agent baseline, under the same browser acceptance as profile 1 ----
log('baseline ...');
{
  const unit = spawnSync(process.execPath, ['--test', 'benchmarks/baseline/state.test.mjs'], { encoding: 'utf8' });
  const count = re => Number((unit.stdout.match(re) ?? [])[1] ?? NaN);
  const results = {};
  for (const mode of ['persistent', 'session']) {
    try {
      const r = await browserCheck(`benchmarks/baseline/${mode}`, mode, { enforceNetwork: false, enforceRetention: false, storageKey: 'standalone-todo-v1' });
      results[mode] = { passed: true, checks: r.checks, networkDenied: r.networkDenied, retentionPurged: r.retentionPurged };
    } catch (e) { results[mode] = { passed: false, failure: `${e.code ?? 'ERROR'}: ${e.message}` }; }
  }
  report.baseline = { stateTests: { exitCode: unit.status, pass: count(/ℹ pass (\d+)/), fail: count(/ℹ fail (\d+)/) }, browser: results, recordedEffort: read('benchmarks/baseline/measurement.json') };
}

report.generatedAt = new Date().toISOString(); // observation metadata, outside every reproducible payload
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2) + '\n');

const p1 = report.profile1, c2 = report.contract2, bl = report.baseline;
const row = (k, v) => console.log(`  ${k.padEnd(52)} ${v}`);
console.log('\nAICL benchmark (measured this run; see output/benchmark/report.json)');
console.log(`environment: Node ${report.environment.node} (lock ${report.environment.requiredNode}${report.environment.nodeMatchesLock ? '' : ', MISMATCH'}), ${report.environment.platform}/${report.environment.arch}`);
console.log('\nprofile aicl.offline-todo/1 (accepted)');
row('release (persistent, session)', p1.release.join(', '));
row('clean build / incremental lifetime change (ms)', `${p1.cleanBuildMs} / ${p1.incrementalBuildMs}`);
row('files regenerated by lifetime change', `${p1.regeneratedOnLifetimeChange.length}/${p1.sourceFiles} (${p1.regeneratedOnLifetimeChange.join(', ')})`);
row('incremental == clean build (whole tree, bytes)', `${p1.incrementalEqualsClean.identical} (${p1.incrementalEqualsClean.files} files)`);
row('two clean builds identical (bytes)', p1.cleanBuildsReproduce.identical);
console.log('\nprofile aicl.contract/2 (PROPOSED, ADR-009)');
for (const [name, r] of [['todo', c2.todo.initial], ['service desk', c2.serviceDesk]]) {
  row(`${name}: release, build ms`, `${r.release}, ${r.buildMs}`);
  row(`${name}: model check (depth, states, transitions, inductive)`, `${r.modelCheck.depthCompleted}, ${r.modelCheck.states}, ${r.modelCheck.transitions}, ${r.modelCheck.inductiveStates}`);
  row(`${name}: translation validation (transitions, restores)`, `${r.translation.steps}, ${r.translation.restores}`);
  row(`${name}: browser checks`, r.browserChecks.length);
}
row('todo: contract lines -> generated lines (+ shared runtime)', `${c2.todo.size.contractLines} -> ${c2.todo.size.generatedLines} (+${c2.todo.size.sharedRuntimeLines})`);
row('service desk: contract lines -> generated lines', `${c2.serviceDesk.size.contractLines} -> ${c2.serviceDesk.size.generatedLines} (+${c2.serviceDesk.size.sharedRuntimeLines})`);
row('todo lifetime revision: files regenerated', `${c2.todo.lifetimeRevision.regenerated.length} (${c2.todo.lifetimeRevision.regenerated.join(', ')})`);
row('todo incremental == clean / clean builds identical', `${c2.todo.incrementalEqualsClean.identical} / ${c2.todo.cleanBuildsReproduce.identical}`);
for (const [app, m] of Object.entries(report.mutation)) row(`seeded defects caught (${app})`, `${m.caught}/${m.mutants}`);
console.log('\nstandalone coding-agent baseline (same browser acceptance; network and retention recorded, not enforced)');
row('state tests', `${bl.stateTests.pass} pass, ${bl.stateTests.fail} fail`);
for (const [mode, r] of Object.entries(bl.browser)) row(`browser ${mode}`, r.passed ? `pass; CSP network denial ${r.networkDenied}; retention purge ${r.retentionPurged ?? 'n/a'}` : r.failure);
row('recorded agent effort (initial / change, s)', `${bl.recordedEffort.initialSourceElapsedSeconds} / ${bl.recordedEffort.sessionChangeElapsedSeconds}`);
for (const n of report.notes) console.log(`\nnote: ${n}`);
const failures = [
  p1.release.some(x => x !== 'RESEARCH_READY') && 'profile 1 not research-ready',
  !p1.incrementalEqualsClean.identical && 'profile 1 incremental differs from clean',
  !p1.cleanBuildsReproduce.identical && 'profile 1 clean builds differ',
  !c2.todo.incrementalEqualsClean.identical && 'contract/2 incremental differs from clean',
  !c2.todo.cleanBuildsReproduce.identical && 'contract/2 clean builds differ',
  bl.stateTests.exitCode !== 0 && 'baseline state tests failed'
].filter(Boolean);
if (failures.length) { console.error(`\nBENCHMARK FAILED: ${failures.join('; ')}`); process.exitCode = 1; }
