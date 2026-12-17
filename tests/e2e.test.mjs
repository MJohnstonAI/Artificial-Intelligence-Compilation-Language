// End-to-end builds with real Chromium acceptance. Requires `npm run setup` once; never skipped (AGENTS.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { read, digest } from '../compiler/core.mjs';
import { build, walk } from '../compiler/build.mjs';
import { buildContract, verifyContractOutput } from '../compiler/contract/build.mjs';

const OUT = 'output/test-e2e';
const trust = read('tests/fixtures/research-trust.json');
const contract = (app, rev, parent = null) => ({ icc: read(`examples/contracts/${app}/r${rev}.icc.json`), snapshot: read(`examples/contracts/${app}/snapshot.json`), envelope: read(`examples/contracts/${app}/r${rev}.approval.json`), trust, parent });
const tree = dir => Object.fromEntries(walk(dir).map(p => [path.relative(dir, p).replaceAll('\\', '/'), fs.readFileSync(p, 'utf8')]));
const withBrowser = async fn => {
  try { return await fn(); } catch (e) {
    if (/Executable doesn't exist|browserType\.launch/.test(e.message)) throw new Error(`Chromium is not installed: run \`npm run setup\` once. (${e.message.split('\n')[0]})`);
    throw e;
  }
};
const bad = async (fn, code) => assert.rejects(fn, e => e.code === code);

test.before(() => fs.rmSync(OUT, { recursive: true, force: true }));
test.after(() => fs.rmSync(OUT, { recursive: true, force: true }));

test('contract/2: lifetime revision regenerates one file and equals a clean build byte-for-byte', { timeout: 180000 }, () => withBrowser(async () => {
  const r1 = await buildContract({ ...contract('todo', 1), out: `${OUT}/todo` });
  assert.equal(r1.release, 'EXPERIMENTAL');
  assert.deepEqual(r1.browser.checks.filter(c => c.startsWith('op:')).sort(), ['op:add', 'op:clearDone', 'op:remove', 'op:toggle']);
  const r2 = await buildContract({ ...contract('todo', 2, read('examples/contracts/todo/r1.icc.json')), out: `${OUT}/todo` });
  assert.deepEqual(r2.regenerated, ['storage.mjs']);
  assert.ok(r2.browser.checks.includes('retention-purge'));
  const clean = await buildContract({ ...contract('todo', 2, read('examples/contracts/todo/r1.icc.json')), out: `${OUT}/todo-clean` });
  assert.deepEqual(tree(`${OUT}/todo`), tree(`${OUT}/todo-clean`)); // incremental == clean, including evidence and provenance
  assert.equal(r2.artifactHash, clean.artifactHash);
  // Edited output is detected by verification and refused as a build base.
  fs.appendFileSync(`${OUT}/todo/model.mjs`, '\n// hand edit\n');
  assert.throws(() => verifyContractOutput(`${OUT}/todo`, trust), e => e.code === 'TAMPER');
  await bad(() => buildContract({ ...contract('todo', 2, read('examples/contracts/todo/r1.icc.json')), out: `${OUT}/todo` }), 'TAMPER');
  // An output can only move to its direct approved child: r1 cannot replace r2.
  await bad(() => buildContract({ ...contract('todo', 1), out: `${OUT}/todo-clean` }), 'LINEAGE');
}));

test('contract/2: a structurally different program compiles through the same compiler', { timeout: 180000 }, () => withBrowser(async () => {
  const r = await buildContract({ ...contract('service-desk', 1), out: `${OUT}/service-desk` });
  assert.equal(r.release, 'EXPERIMENTAL');
  for (const op of ['open', 'start', 'resolve', 'reopen', 'escalate', 'archive']) assert.ok(r.browser.checks.includes(`op:${op}`), op);
  for (const c of ['reject:precondition', 'text-injection', 'retention-purge', 'network-csp']) assert.ok(r.browser.checks.includes(c), c);
  assert.ok(r.translation.steps > 1000);
}));

test('profile 1: persistent build, approved session revision and retention purge', { timeout: 180000 }, () => withBrowser(async () => {
  const b = mode => ({ icc: read(`examples/todo/${mode}.icc.json`), snapshot: read('examples/todo/snapshot.json'), envelope: read(`examples/todo/${mode}.approval.json`), trust, parent: mode === 'session' ? read('examples/todo/persistent.icc.json') : null });
  const p = await build({ ...b('persistent'), out: `${OUT}/p1` });
  assert.equal(p.release, 'RESEARCH_READY');
  const s = b('session'), patch = { base: digest(s.parent), next: digest(s.icc), parent: digest(s.parent), allowedChanges: 'storage-lifetime-only', observation: 'Approved storage lifetime change' };
  const r = await build({ ...s, out: `${OUT}/p1`, patch });
  assert.equal(r.release, 'RESEARCH_READY');
  assert.deepEqual(r.regenerated, ['storage.mjs', 'storage.test.mjs']);
  assert.equal(r.browser.retentionPurged, true);
}));
