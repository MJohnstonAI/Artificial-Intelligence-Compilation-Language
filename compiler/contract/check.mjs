// aicl.contract/2 static checker: schema, grounding, naming, typing, effect scope, coverage,
// information flow and retention. Reports every diagnostic it can find in one pass.
import { schemaErrors, digest } from '../core.mjs';
import { analyze, assignable, flowsTo, join, lifetimeAtMost, LIFETIMES, declaredType } from './expr.mjs';

const S2 = 'urn:aicl:contract:2';
// Names that would collide with generated-code bindings or inherited object properties.
export const RESERVED = new Set(['item', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString']);
const ANCHOR_TYPES = { entity: 'Entity', state: 'State', operation: 'Capability', goal: 'Goal' };

export function diagnosticsCollector() {
  const list = [];
  const report = (code, path, message, extra = {}) => list.push({ severity: 'error', code, path, message, ...extra });
  const warn = (code, path, message, extra = {}) => list.push({ severity: 'warning', code, path, message, ...extra });
  return { list, report, warn, errors: () => list.filter(d => d.severity === 'error') };
}

export function checkContract(icc, snapshot) {
  const d = diagnosticsCollector(), { report, warn } = d;
  for (const e of schemaErrors('ICC', icc, S2)) report('SCHEMA', e.path, e.message);
  for (const e of schemaErrors('WKGSnapshot', snapshot, S2)) report('SCHEMA', `snapshot:${e.path}`, e.message);
  if (d.errors().length) return { diagnostics: d.list, info: null }; // later phases need well-shaped input
  if (digest(snapshot) !== icc.snapshot) report('SNAPSHOT_HASH', '/snapshot', 'contract is not sealed against this WKG snapshot');

  // Grounding: every nominal anchor must resolve, with the right ontology type, in the sealed snapshot.
  const anchors = new Map();
  snapshot.anchors.forEach((a, i) => { if (anchors.has(a.id)) report('DUPLICATE', `snapshot:/anchors/${i}`, `anchor ${a.id} declared twice`); anchors.set(a.id, a.type); });
  const ground = (anchor, role, path) => {
    const type = anchors.get(anchor);
    if (!type) report('UNGROUNDED', path, `${anchor} is not in the sealed WKG snapshot`, { hint: `add a ${ANCHOR_TYPES[role]} anchor to a derived snapshot before sealing` });
    else if (type !== ANCHOR_TYPES[role]) report('ANCHOR_TYPE', path, `${anchor} is a ${type}, expected ${ANCHOR_TYPES[role]}`);
  };

  // One namespace for code-facing names: requirements cover entities' states and operations by name.
  const names = new Map();
  const declare = (name, path, kind) => {
    if (RESERVED.has(name)) report('RESERVED', path, `${JSON.stringify(name)} is reserved`);
    if (names.has(name)) report('DUPLICATE', path, `${JSON.stringify(name)} already names a ${names.get(name).kind} at ${names.get(name).path}`);
    else names.set(name, { kind, path });
  };
  const checkType = (t, path) => {
    if (t.kind === 'text' && t.minLength > t.maxLength) report('TYPE_BOUNDS', path, 'minLength exceeds maxLength');
    if (t.kind === 'int' && t.min > t.max) report('TYPE_BOUNDS', path, 'min exceeds max');
    if (t.kind === 'enum') t.values.forEach((v, i) => RESERVED.has(v) && report('RESERVED', `${path}/values/${i}`, `${JSON.stringify(v)} is reserved`));
  };

  const entities = new Map();
  icc.entities.forEach((e, i) => {
    const p = `/entities/${i}`;
    declare(e.name, `${p}/name`, 'entity'); ground(e.anchor, 'entity', `${p}/anchor`);
    const fields = new Map();
    e.fields.forEach((f, j) => {
      if (RESERVED.has(f.name)) report('RESERVED', `${p}/fields/${j}/name`, `${JSON.stringify(f.name)} is reserved`);
      if (fields.has(f.name)) report('DUPLICATE', `${p}/fields/${j}/name`, `field ${f.name} declared twice`);
      checkType(f.type, `${p}/fields/${j}/type`);
      fields.set(f.name, f);
    });
    entities.set(e.name, { ...e, fields });
  });
  const states = new Map();
  icc.state.forEach((s, i) => {
    const p = `/state/${i}`;
    declare(s.name, `${p}/name`, 'state'); ground(s.anchor, 'state', `${p}/anchor`);
    if (!entities.has(s.entity)) report('UNKNOWN_ENTITY', `${p}/entity`, `no entity named ${JSON.stringify(s.entity)}`);
    else states.set(s.name, s);
  });

  // Retention: a collection may live no longer than its most restricted field's classification allows.
  const retention = [];
  icc.state.forEach((s, i) => {
    const e = entities.get(s.entity); if (!e) return;
    const label = join(...[...e.fields.values()].map(f => f.classification));
    const limit = [...e.fields.values()].map(f => icc.policies.retention[f.classification]).reduce((a, b) => (lifetimeAtMost(a, b) ? a : b), 'persistent');
    const ok = lifetimeAtMost(s.lifetime, limit);
    retention.push({ state: s.name, label, lifetime: s.lifetime, limit, ok });
    if (!ok) report('RETENTION', `/state/${i}/lifetime`, `${s.name} holds ${label} data; policy allows at most ${limit} retention, contract asks for ${s.lifetime}`, { hint: `use lifetime ${limit} or reclassify the data` });
  });

  const scopeFor = (params, rowEntity) => ({ params, vars: new Map(rowEntity ? [['item', rowEntity]] : []), entities, states });
  const operations = new Map(), flows = [];
  icc.operations.forEach((o, i) => {
    const p = `/operations/${i}`;
    declare(o.name, `${p}/name`, 'operation'); ground(o.anchor, 'operation', `${p}/anchor`);
    const params = new Map();
    o.params.forEach((x, j) => {
      if (RESERVED.has(x.name)) report('RESERVED', `${p}/params/${j}/name`, `${JSON.stringify(x.name)} is reserved`);
      if (params.has(x.name)) report('DUPLICATE', `${p}/params/${j}/name`, `parameter ${x.name} declared twice`);
      checkType(x.type, `${p}/params/${j}/type`);
      params.set(x.name, x);
    });
    let rowEntity = null;
    if (o.row !== null) { const s = states.get(o.row); if (!s) report('UNKNOWN_STATE', `${p}/row`, `no state named ${JSON.stringify(o.row)}`); else rowEntity = s.entity; }
    if (o.row !== null && !rowEntity) return;
    const scope = scopeFor(params, rowEntity);
    const requires = analyze(o.requires, scope, report, `${p}/requires`);
    if (requires && requires.type.kind !== 'bool') report('TYPE_MISMATCH', `${p}/requires`, 'requires must be bool');
    const pc = requires ? requires.label : 'public'; // implicit flow: the guard decides whether the write happens
    const reads = new Set(requires ? requires.reads : []), writes = new Set();
    const ef = o.effect, ep = `${p}/effect`;
    const assignInto = (entityName, assigns, complete) => {
      const e = entities.get(entityName), seen = new Set();
      assigns.forEach((a, j) => {
        const ap = `${ep}/assign/${j}`, f = e.fields.get(a.field);
        if (!f) { report('UNKNOWN_FIELD', `${ap}/field`, `entity ${entityName} has no field ${JSON.stringify(a.field)}`); return; }
        if (seen.has(a.field)) report('DUPLICATE_ASSIGN', `${ap}/field`, `field ${a.field} assigned twice`);
        seen.add(a.field); writes.add(`${entityName}.${a.field}`);
        const r = analyze(a.value, scope, report, `${ap}/value`); if (!r) return;
        r.reads.forEach(x => reads.add(x));
        const ok = assignable(r.type, declaredType(f.type));
        if (ok !== true) report(ok.includes('member') ? 'ENUM_VALUE' : 'TYPE_MISMATCH', `${ap}/value`, ok);
        const label = join(r.label, pc);
        flows.push({ operation: o.name, field: `${entityName}.${a.field}`, from: label, to: f.classification, ok: flowsTo(label, f.classification) });
        if (!flowsTo(label, f.classification)) report('FLOW', `${ap}/value`, `${label} data cannot flow into ${f.classification} field ${entityName}.${a.field}`, { hint: 'raise the field classification or stop reading the more restricted value (including in requires)' });
      });
      if (complete) for (const f of e.fields.keys()) if (!seen.has(f)) report('MISSING_ASSIGN', `${ep}/assign`, `insert must assign every field; ${f} is missing`);
    };
    if (ef.kind === 'insert') {
      if (o.row !== null) report('EFFECT_SCOPE', `${p}/row`, 'insert is a collection operation; row must be null');
      const s = states.get(ef.into);
      if (!s) report('UNKNOWN_STATE', `${ep}/into`, `no state named ${JSON.stringify(ef.into)}`);
      else { writes.add(ef.into); assignInto(s.entity, ef.assign, true); }
    } else if (ef.kind === 'update' || ef.kind === 'remove') {
      if (o.row === null) report('EFFECT_SCOPE', `${ep}/kind`, `${ef.kind} acts on one selected item; row must name a state`);
      else { writes.add(o.row); if (ef.kind === 'update') assignInto(rowEntity, ef.assign, false); }
    } else if (ef.kind === 'removeWhere') {
      if (o.row !== null) report('EFFECT_SCOPE', `${p}/row`, 'removeWhere is a collection operation; row must be null');
      const s = states.get(ef.from);
      if (!s) report('UNKNOWN_STATE', `${ep}/from`, `no state named ${JSON.stringify(ef.from)}`);
      else if (scope.vars.has(ef.as) || params.has(ef.as)) report('SHADOWED_VAR', `${ep}/as`, `${JSON.stringify(ef.as)} is already bound`);
      else {
        writes.add(ef.from);
        const r = analyze(ef.where, { ...scope, vars: new Map([...scope.vars, [ef.as, s.entity]]) }, report, `${ep}/where`);
        if (r) { r.reads.forEach(x => reads.add(x)); if (r.type.kind !== 'bool') report('TYPE_MISMATCH', `${ep}/where`, 'where must be bool'); }
      }
    }
    operations.set(o.name, { ...o, params, reads: [...reads].sort(), writes: [...writes].sort() });
  });

  const invariants = new Map();
  icc.invariants.forEach((inv, i) => {
    if (invariants.has(inv.id)) report('DUPLICATE', `/invariants/${i}/id`, `invariant ${inv.id} declared twice`);
    const r = analyze(inv.holds, scopeFor(new Map(), null), report, `/invariants/${i}/holds`);
    if (r && r.type.kind !== 'bool') report('TYPE_MISMATCH', `/invariants/${i}/holds`, 'invariant must be bool');
    invariants.set(inv.id, { ...inv, reads: r ? [...r.reads].sort() : [] });
  });

  // Coverage: nothing is built that no approved requirement asks for, and every requirement is grounded.
  const covered = new Set(), requirementIds = new Set();
  icc.requirements.forEach((r, i) => {
    if (requirementIds.has(r.id)) report('DUPLICATE', `/requirements/${i}/id`, `requirement ${r.id} declared twice`);
    requirementIds.add(r.id);
    ground(r.goal, 'goal', `/requirements/${i}/goal`);
    r.covers.forEach((n, j) => {
      const k = names.get(n)?.kind;
      if (k !== 'operation' && k !== 'state') report('UNKNOWN_COVER', `/requirements/${i}/covers/${j}`, `${JSON.stringify(n)} is not an operation or state`);
      covered.add(n);
    });
  });
  for (const [n, { kind, path }] of names) if ((kind === 'operation' || kind === 'state') && !covered.has(n)) report('UNREQUIRED', path, `${kind} ${n} is not covered by any requirement`, { hint: 'remove it or add it to an approved requirement' });
  icc.entities.forEach((e, i) => { if (!icc.state.some(s => s.entity === e.name)) warn('UNUSED_ENTITY', `/entities/${i}`, `entity ${e.name} is not stored in any state`); });

  // Effects are derived, never declared: the closed vocabulary has no network, secret or code-loading construct.
  const effects = icc.state.flatMap(s => [
    { id: `effect:state.${s.name}`, kind: 'state', state: s.name },
    ...(s.lifetime === 'none' ? [] : [{ id: `effect:storage.${s.name}`, kind: 'storage', state: s.name, lifetime: s.lifetime }])
  ]);
  const info = { entities, states, operations, invariants, retention, flows, effects, lifetimes: LIFETIMES };
  return { diagnostics: d.list, info };
}

export const summarize = diagnostics => diagnostics.map(x => `${x.code} at ${x.path}: ${x.message}`).join('; ');
