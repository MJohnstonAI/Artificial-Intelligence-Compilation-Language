// SHG for aicl.contract/2: requirement -> goal -> operation -> field/state -> effect -> binding -> artifact.
// Artifact node labels are digests of the projection their emitter receives, so "artifact node changed"
// and "file must be regenerated" are the same fact; the build checks that the graph explains every regeneration.
import { check, validate, digest, canonical } from '../core.mjs';
import { impact } from '../semantic.mjs';
import { kinds } from '../../tools/schema-source-contract2.mjs';
import { projections, SOURCE } from './lower.mjs';

const S2 = 'urn:aicl:contract:2';
const ANCHORED = { Goal: 'Goal', Data: 'Entity', State: 'State', Capability: 'Capability' };
const BINDINGS = { persistent: 'localStorage', session: 'sessionStorage', none: 'memory' };

export function contractGraph(icc, snapshot, info) {
  const nodes = [], edges = [];
  const add = (id, kind, refs = [], anchor = null, label = id) => {
    nodes.push({ id, kind, refs: [...new Set(refs)].sort(), anchor, label });
    if (refs.length) edges.push({ id: `edge.${id}`, relation: 'depends_on', sources: [id], targets: [...new Set(refs)].sort() });
  };
  add('icc', 'ProvenanceReference', [], null, digest(icc));
  add('target.web', 'Target', ['icc'], null, 'web.offline');
  add('target.app', 'Target', ['icc'], null, canonical({ id: icc.id, title: icc.title })); // identity: title, storage namespace
  add('policy.contract', 'Policy', ['icc'], null, canonical(icc.policies));
  add('boundary.browser', 'TrustBoundary', ['target.web'], null, 'browser origin');
  const goals = new Map();
  for (const r of icc.requirements) {
    add(`requirement:${r.id}`, 'Requirement', ['icc'], null, canonical(r));
    if (!goals.has(r.goal)) goals.set(r.goal, []);
    goals.get(r.goal).push(`requirement:${r.id}`);
  }
  for (const [goal, reqs] of goals) add(`goal:${goal}`, 'Goal', reqs, goal, goal);
  const goalsCovering = name => icc.requirements.filter(r => r.covers.includes(name)).map(r => `goal:${r.goal}`);
  for (const e of icc.entities) {
    add(`entity:${e.name}`, 'Data', ['icc'], e.anchor, canonical({ name: e.name, label: e.label }));
    for (const f of e.fields) add(`field:${e.name}.${f.name}`, 'Field', [`entity:${e.name}`], null, canonical(f));
  }
  for (const s of icc.state) {
    add(`state:${s.name}`, 'State', [`entity:${s.entity}`, ...goalsCovering(s.name)], s.anchor, canonical({ name: s.name, label: s.label, entity: s.entity, maxItems: s.maxItems }));
    add(`effect:state.${s.name}`, 'Effect', [`state:${s.name}`], null, 'state');
    add(`effect:storage.${s.name}`, 'Effect', [`state:${s.name}`, 'policy.contract'], null, s.lifetime);
    add(`binding:storage.${s.name}`, 'Binding', [`effect:storage.${s.name}`, 'target.web', 'boundary.browser'], null, BINDINGS[s.lifetime]);
  }
  const readRefs = reads => reads.map(r => (r.startsWith('param:') ? null : r.includes('.') ? `field:${r}` : `state:${r}`)).filter(Boolean);
  for (const o of icc.operations) {
    const op = info.operations.get(o.name);
    add(`operation:${o.name}`, 'Capability', [...goalsCovering(o.name), ...readRefs(op.reads), ...op.writes.map(w => (w.includes('.') ? `field:${w}` : `effect:state.${w}`))], o.anchor, canonical(o));
  }
  for (const inv of icc.invariants) add(`invariant:${inv.id}`, 'Invariant', ['icc', ...readRefs(info.invariants.get(inv.id).reads)], null, canonical(inv));

  // Artifacts depend on exactly the declarations their projection is built from.
  const proj = projections(icc);
  const fieldsAll = icc.entities.flatMap(e => [`entity:${e.name}`, ...e.fields.map(f => `field:${e.name}.${f.name}`)]);
  const statesAll = icc.state.map(s => `state:${s.name}`), opsAll = icc.operations.map(o => `operation:${o.name}`);
  const deps = {
    'index.html': ['target.web', 'target.app'], 'ui.mjs': ['target.web'], 'style.css': ['target.web'], 'package.json': ['target.web', 'target.app'],
    'app.mjs': [...fieldsAll, ...statesAll, ...opsAll, 'target.app'],
    'model.mjs': [...fieldsAll, ...statesAll, ...opsAll, ...icc.invariants.map(i => `invariant:${i.id}`)],
    'storage.mjs': [...icc.state.map(s => `binding:storage.${s.name}`), 'target.app']
  };
  deps['model.test.mjs'] = deps['model.mjs'];
  for (const name of SOURCE) add(`artifact:${name}`, 'Artifact', deps[name], null, digest(proj[name]));

  add('test:translation', 'Test', ['artifact:model.mjs', ...opsAll]);
  add('test:browser', 'Test', SOURCE.map(n => `artifact:${n}`));
  for (const [id, refs] of Object.entries({
    contract: ['policy.contract', ...opsAll, ...statesAll],
    invariants: [...opsAll, ...icc.invariants.map(i => `invariant:${i.id}`)],
    source: ['artifact:ui.mjs', 'artifact:style.css'],
    translation: ['test:translation'], unit: ['artifact:model.test.mjs'], browser: ['test:browser']
  })) add(`proof:${id}`, 'ProofObligation', refs);
  // The retention policy holds jointly over every storage binding at once - a semantic constraint, not a build edge.
  edges.push({ id: 'joint.retention', relation: 'jointly_requires', sources: ['proof:contract'], targets: ['policy.contract', ...icc.state.map(s => `binding:storage.${s.name}`)] });
  const graph = { version: '2', icc: digest(icc), snapshot: icc.snapshot, nodes, edges };
  validateContractGraph(graph, snapshot);
  return graph;
}

export function validateContractGraph(graph, snapshot) {
  validate('SHG', graph, S2);
  check(new Set(graph.nodes.map(n => n.id)).size === graph.nodes.length, 'DUPLICATE', 'nodes');
  check(new Set(graph.edges.map(e => e.id)).size === graph.edges.length, 'DUPLICATE', 'edges');
  check(graph.snapshot === digest(snapshot), 'SNAPSHOT_HASH', 'SHG snapshot mismatch');
  const ids = new Set(graph.nodes.map(n => n.id)), anchors = new Map(snapshot.anchors.map(a => [a.id, a.type]));
  for (const n of graph.nodes) {
    check(kinds.includes(n.kind), 'TYPE', `unknown node kind ${n.kind}`);
    if (ANCHORED[n.kind]) check(anchors.get(n.anchor) === ANCHORED[n.kind], 'TYPE', `${n.id} must be grounded as ${ANCHORED[n.kind]}`);
    else check(n.anchor === null, 'TYPE', `internal node ${n.id} must not invent an anchor`);
    for (const r of n.refs) check(ids.has(r), 'DANGLING', `${n.id} -> ${r}`);
  }
  for (const e of graph.edges) {
    for (const x of [...e.sources, ...e.targets]) check(ids.has(x), 'DANGLING', e.id);
    if (e.relation === 'jointly_requires') check(new Set([...e.sources, ...e.targets]).size >= 3, 'HYPEREDGE', 'joint edge needs >=3 participants');
  }
  for (const n of graph.nodes) {
    const targets = graph.edges.filter(e => e.relation === 'depends_on' && e.sources.includes(n.id)).flatMap(e => e.targets);
    check([...new Set(targets)].sort().join() === n.refs.join(), 'GRAPH', `dependency projections differ for ${n.id}`);
  }
  return true;
}

export function contractDiff(a, b) {
  const am = new Map(a.nodes.map(n => [n.id, n])), bm = new Map(b.nodes.map(n => [n.id, n]));
  const added = [...bm.keys()].filter(x => !am.has(x)), removed = [...am.keys()].filter(x => !bm.has(x));
  const changed = [...bm.keys()].filter(x => am.has(x) && x !== 'icc' && digest(am.get(x)) !== digest(bm.get(x)));
  // Impact of semantic change only: closure from changed declarations (artifact nodes are consequences, not causes).
  const causes = x => !x.startsWith('artifact:');
  return validate('SemanticDiff', {
    from: a.icc, to: b.icc, added: added.sort(), removed: removed.sort(), changed: changed.sort(),
    affected: [...new Set([...impact(a, [...removed, ...changed].filter(causes)), ...impact(b, [...added, ...changed].filter(causes))])].sort()
  }, S2);
}
