// aicl.contract/2 reference semantics (trusted interpreter) and bounded model checker.
// The machine accepts the contract or its model projection: only entities/state/operations/invariants are read.
import { evaluate } from './expr.mjs';

export const DEFAULT_BOUNDS = Object.freeze({ depth: 4, maxStates: 50000, scopeItems: 3, inductiveStates: 20000, sample: 2000 });

export function validValue(t, v) {
  switch (t.kind) {
    case 'text': return typeof v === 'string' && v.length >= t.minLength && v.length <= t.maxLength;
    case 'bool': return typeof v === 'boolean';
    case 'int': return Number.isInteger(v) && v >= t.min && v <= t.max;
    case 'enum': return typeof v === 'string' && t.values.includes(v);
  }
  return false;
}

const isRecord = x => x !== null && typeof x === 'object' && !Array.isArray(x);

export function machine(m) {
  const entities = new Map(m.entities.map(e => [e.name, e]));
  const fieldsOf = s => entities.get(s.entity).fields;
  const ops = new Map(m.operations.map(o => [o.name, { ...o, sortedParams: o.params.map(p => p.name).sort().join() }]));
  const initial = () => Object.fromEntries(m.state.map(s => [s.name, []]));
  // Runtime monitor: refinement types, then invariants, in declaration order (first failure is reported).
  function monitor(state) {
    for (const s of m.state) for (const r of state[s.name]) for (const f of fieldsOf(s)) if (!validValue(f.type, r[f.name])) return { ok: false, reason: 'refinement', detail: `${s.name}.${f.name}` };
    for (const inv of m.invariants) if (!evaluate(inv.holds, { args: {}, vars: {}, state })) return { ok: false, reason: 'invariant', detail: inv.id };
    return null;
  }
  // Transition without the monitor; returns the candidate post-state for diagnostics.
  function transition(state, name, args, row = null) {
    const o = ops.get(name);
    if (!o) return { ok: false, reason: 'operation', detail: null };
    let item;
    if (o.row !== null) {
      const rows = state[o.row];
      if (!Number.isInteger(row) || row < 0 || row >= rows.length) return { ok: false, reason: 'row', detail: null };
      item = rows[row];
    }
    if (!isRecord(args) || Object.keys(args).sort().join() !== o.sortedParams) return { ok: false, reason: 'argument', detail: null };
    for (const p of o.params) if (!validValue(p.type, args[p.name])) return { ok: false, reason: 'argument', detail: p.name };
    const env = { args, vars: item ? { item } : {}, state };
    if (!evaluate(o.requires, env)) return { ok: false, reason: 'precondition', detail: null };
    const next = { ...state }, ef = o.effect;
    if (ef.kind === 'insert') {
      const decl = m.state.find(s => s.name === ef.into);
      if (state[ef.into].length >= decl.maxItems) return { ok: false, reason: 'capacity', detail: ef.into };
      const values = new Map(ef.assign.map(a => [a.field, evaluate(a.value, env)]));
      next[ef.into] = [...state[ef.into], Object.fromEntries(fieldsOf(decl).map(f => [f.name, values.get(f.name)]))];
    } else if (ef.kind === 'update') {
      const values = ef.assign.map(a => [a.field, evaluate(a.value, env)]); // simultaneous: all read the pre-state
      const record = { ...item }; for (const [f, v] of values) record[f] = v;
      next[o.row] = state[o.row].map((x, i) => (i === row ? record : x));
    } else if (ef.kind === 'remove') {
      next[o.row] = state[o.row].filter((_, i) => i !== row);
    } else if (ef.kind === 'removeWhere') {
      next[ef.from] = state[ef.from].filter(x => !evaluate(ef.where, { ...env, vars: { ...env.vars, [ef.as]: x } }));
    }
    return { ok: true, state: next };
  }
  function step(state, name, args, row = null) {
    const r = transition(state, name, args, row);
    if (!r.ok) return r;
    return monitor(r.state) ?? r;
  }
  // Decode stored collections; invalid collections are discarded, an inconsistent whole falls back to initial().
  function restore(parts) {
    const state = {}; let ok = true;
    for (const s of m.state) {
      const raw = isRecord(parts) ? parts[s.name] : null;
      state[s.name] = [];
      if (raw === null || raw === undefined) continue;
      let value; try { value = JSON.parse(raw); } catch { ok = false; continue; }
      const fields = fieldsOf(s), names = fields.map(f => f.name).sort().join();
      if (!Array.isArray(value) || value.length > s.maxItems || !value.every(x => isRecord(x) && Object.keys(x).sort().join() === names && fields.every(f => validValue(f.type, x[f.name])))) { ok = false; continue; }
      state[s.name] = value.map(x => Object.fromEntries(fields.map(f => [f.name, x[f.name]])));
    }
    if (monitor(state)) return { ok: false, state: initial() };
    return { ok, state };
  }
  return { initial, transition, step, restore, monitor, ops, entities, fieldsOf };
}

const uniq = xs => [...new Set(xs)];
// Small-scope value domains: boundary and whitespace edge cases first (they find the most bugs).
export function argValues(t) {
  switch (t.kind) {
    case 'text': return uniq(['', ' ', ' b ', ' '.repeat(t.minLength), 'a'.repeat(Math.max(t.minLength, 1)), 'a'.repeat(t.maxLength)]).filter(v => validValue(t, v));
    case 'bool': return [false, true];
    case 'int': return uniq([t.min, t.min + 1, 0, t.max - 1, t.max]).filter(v => validValue(t, v));
    case 'enum': return [...t.values];
  }
}
export function probeValues(t) {
  switch (t.kind) {
    case 'text': return uniq([...(t.minLength > 0 ? ['a'.repeat(t.minLength - 1)] : []), 'a'.repeat(t.maxLength + 1), 7]);
    case 'bool': return ['true'];
    case 'int': return [t.min - 1, t.max + 1, 1.5];
    case 'enum': return ['__invalid__'];
  }
}
function itemValues(t) {
  if (t.kind === 'text') return uniq([' '.repeat(t.minLength), 'a'.repeat(Math.max(t.minLength, 1))]).filter(v => validValue(t, v));
  if (t.kind === 'int') return uniq([t.min, 0, t.max]).filter(v => validValue(t, v));
  return argValues(t);
}
function product(lists, cap) {
  let out = [[]];
  for (const l of lists) { out = out.flatMap(p => l.map(x => [...p, x])); if (out.length > cap) return null; }
  return out;
}
// Greedy all-pairs coverage: every value of every parameter meets every value of every other parameter
// in at least one row. Deterministic (first uncovered pair, then the value covering most new pairs).
export function pairwise(domains) {
  if (domains.length < 2) return product(domains, Infinity);
  const uncovered = new Set();
  const pk = (i, a, j, b) => `${i}:${a}|${j}:${b}`;
  domains.forEach((di, i) => domains.forEach((dj, j) => { if (i < j) di.forEach((_, a) => dj.forEach((_, b) => uncovered.add(pk(i, a, j, b)))); }));
  const rows = [];
  while (uncovered.size) {
    const [first] = uncovered, [[i, a], [j, b]] = first.split('|').map(x => x.split(':').map(Number));
    const row = domains.map(() => -1); row[i] = a; row[j] = b;
    domains.forEach((d, k) => {
      if (row[k] !== -1) return;
      let best = 0, score = -1;
      d.forEach((_, v) => { const s = row.reduce((n, x, m) => n + (x !== -1 && uncovered.has(m < k ? pk(m, x, k, v) : pk(k, v, m, x)) ? 1 : 0), 0); if (s > score) { score = s; best = v; } });
      row[k] = best;
    });
    row.forEach((x, m) => row.forEach((y, n) => { if (m < n) uncovered.delete(pk(m, x, n, y)); }));
    rows.push(row.map((x, k) => domains[k][x]));
  }
  return rows;
}
export function argCombos(o, cap = 32) {
  const names = o.params.map(p => p.name), domains = o.params.map(p => argValues(p.type));
  const full = product(domains, cap), rows = full ?? pairwise(domains);
  const valid = rows.map(r => Object.fromEntries(r.map((v, i) => [names[i], v])));
  const base = valid[0] ?? {};
  const probes = [{ ...base, __extra: true }, ...o.params.flatMap(p => probeValues(p.type).map(v => ({ ...base, [p.name]: v })))];
  return { valid, probes, partial: !full };
}

/**
 * Exhaustive bounded verification that preconditions are strong enough for the runtime monitor never to fire:
 *  1. reachability: BFS from initial() to `depth`, at most `scopeItems` items per collection; violations carry the shortest trace;
 *  2. induction: from every invariant-satisfying state over small item domains, no single step may violate an invariant.
 * Neither is a proof for unbounded state; bounds are reported with the result.
 */
export function modelCheck(m, bounds = DEFAULT_BOUNDS) {
  // Symmetry reduction: every construct is invariant under permutation of a collection (quantifiers, count,
  // append, select-any-row, filter), so states equal as multisets have the same behaviours up to row order.
  const M = machine(m), key = s => JSON.stringify(m.state.map(d => s[d.name].map(r => JSON.stringify(r)).sort()));
  const ops = m.operations, combos = new Map(ops.map(o => [o.name, argCombos(o)]));
  const stats = new Map(ops.map(o => [o.name, { operation: o.name, accepted: 0, rejected: 0 }]));
  const violations = [], seenViolation = new Set(), transcript = [];
  let transitions = 0, sampled = 0;
  const scopeItems = bounds.scopeItems;
  const inScope = s => m.state.every(d => s[d.name].length <= Math.min(scopeItems, d.maxItems));
  const record = (state, op, args, row, result) => {
    sampled++;
    if (transcript.length < bounds.sample || (sampled % 37 === 0 && transcript.length < bounds.sample * 2)) transcript.push({ state, op, args, row, expect: result });
  };
  const moves = (s, o, withProbes) => {
    const rows = o.row === null ? [null] : s[o.row].map((_, i) => i), c = combos.get(o.name);
    const args = withProbes ? [...c.valid, ...c.probes] : c.valid;
    return rows.flatMap(row => args.map(a => [row, a]));
  };
  const visited = new Map([[key(M.initial()), { parent: null, via: null }]]);
  const trace = k => { const out = []; for (let n = visited.get(k); n.via; n = visited.get(n.parent)) out.unshift(n.via); return out; };
  let level = [M.initial()], depthCompleted = 0, truncated = false, fixpoint = false;
  for (let depth = 1; depth <= bounds.depth; depth++) {
    const next = [];
    for (const s of level) {
      const sk = key(s);
      for (const o of ops) for (const [row, args] of moves(s, o, depth <= 2)) { // argument probes are state-independent
        const r = M.step(s, o.name, args, row); transitions++;
        record(s, o.name, args, row, r);
        stats.get(o.name)[r.ok ? 'accepted' : 'rejected']++;
        if (!r.ok && (r.reason === 'invariant' || r.reason === 'refinement')) {
          const id = `${o.name}|${r.reason}|${r.detail}`;
          if (!seenViolation.has(id) && violations.length < 10) {
            seenViolation.add(id);
            violations.push({ code: 'INVARIANT_VIOLATION', operation: o.name, reason: r.reason, detail: r.detail, trace: [...trace(sk), { op: o.name, args, row }], preState: s, postState: M.transition(s, o.name, args, row).state });
          }
        }
        if (!r.ok || !inScope(r.state)) continue;
        const k = key(r.state);
        if (visited.has(k)) continue;
        if (visited.size >= bounds.maxStates) { truncated = true; continue; }
        visited.set(k, { parent: sk, via: { op: o.name, args, row } }); next.push(r.state);
      }
    }
    if (truncated) break;
    depthCompleted = depth;
    if (!next.length) { fixpoint = true; break; }
    level = next;
  }

  // Bounded induction over small item domains (counterexamples to induction may be unreachable: strengthen or add invariants).
  const itemsOf = new Map(m.state.map(s => [s.name, (product(M.fieldsOf(s).map(f => itemValues(f.type)), 4096) ?? []).map(vals => Object.fromEntries(M.fieldsOf(s).map((f, i) => [f.name, vals[i]])))]));
  const listsUpTo = (items, k) => { let out = [[]], layer = [[]]; for (let i = 0; i < k; i++) { layer = layer.flatMap(l => items.map(x => [...l, x])); out = out.concat(layer); } return out; };
  const total = k => m.state.reduce((n, s) => n * listsUpTo(itemsOf.get(s.name), Math.min(k, s.maxItems)).length, 1);
  let inductiveItems = total(2) <= bounds.inductiveStates ? 2 : total(1) <= bounds.inductiveStates ? 1 : 0;
  let inductiveStates = 0, inductiveTransitions = 0;
  if (inductiveItems > 0) {
    let candidates = [{}];
    for (const s of m.state) candidates = candidates.flatMap(c => listsUpTo(itemsOf.get(s.name), Math.min(inductiveItems, s.maxItems)).map(l => ({ ...c, [s.name]: l })));
    for (const s of candidates) {
      if (M.monitor(s)) continue; // only states that satisfy every refinement and invariant
      inductiveStates++;
      for (const o of ops) for (const [row, args] of moves(s, o, false)) {
        const r = M.step(s, o.name, args, row); inductiveTransitions++;
        if (inductiveTransitions % 11 === 0) record(s, o.name, args, row, r);
        if (r.ok || (r.reason !== 'invariant' && r.reason !== 'refinement')) continue;
        const id = `${o.name}|${r.reason}|${r.detail}`;
        if (seenViolation.has(id) || violations.length >= 10) continue;
        seenViolation.add(id);
        violations.push({ code: 'NOT_INDUCTIVE', operation: o.name, reason: r.reason, detail: r.detail, trace: [{ op: o.name, args, row }], preState: s, postState: M.transition(s, o.name, args, row).state });
      }
    }
  }
  const enabled = [...stats.values()];
  const report = {
    maxDepth: bounds.depth, depthCompleted, scopeItems, states: visited.size, transitions, truncated, fixpoint,
    inductiveItems, inductiveStates, inductiveTransitions, enabled,
    deadOperations: enabled.filter(x => x.accepted === 0).map(x => x.operation),
    partialArguments: ops.filter(o => combos.get(o.name).partial).map(o => o.name)
  };
  return { report, violations, transcript, restoreCorpus: restoreCorpus(m, itemsOf) };
}

// Stored-data corpus for translation validation of restore(): absent, malformed, wrong shape, valid and invariant-breaking.
function restoreCorpus(m, itemsOf) {
  const corpus = [{}];
  for (const s of m.state) {
    const items = itemsOf.get(s.name), first = items[0] ?? {};
    for (const raw of [null, '', 'not json', '{}', '[]', '[null]', '[{}]', '[{"__proto__":{"x":1}}]', JSON.stringify(items.slice(0, 2)), JSON.stringify([{ ...first, extra: 1 }]), JSON.stringify([Object.fromEntries(Object.keys(first).map(k => [k, 12345678901]))]), ...items.slice(0, 6).map(x => JSON.stringify([x]))])
      corpus.push({ [s.name]: raw });
  }
  return corpus;
}

/** Deterministic acceptance scenario: a short path that exercises every operation it can reach, plus one rejection. */
export function scenario(m, { maxSteps = 16, injection = '<img src=x onerror=alert(1)>' } = {}) {
  const M = machine(m), combos = new Map(m.operations.map(o => [o.name, argCombos(o)]));
  const priority = { insert: 0, update: 1, removeWhere: 2, remove: 3 };
  const order = [...m.operations].sort((a, b) => priority[a.effect.kind] - priority[b.effect.kind]);
  const movesOf = (s, o) => (o.row === null ? [null] : s[o.row].map((_, i) => i)).flatMap(row => combos.get(o.name).valid.map(args => [row, args]));
  const pathTo = (start, target) => { // BFS for the shortest successful path ending with `target`
    const seen = new Set([JSON.stringify(start)]); let frontier = [{ s: start, path: [] }];
    for (let d = 0; d < 4 && frontier.length; d++) {
      const next = [];
      for (const { s, path } of frontier) {
        for (const [row, args] of movesOf(s, target)) { const r = M.step(s, target.name, args, row); if (r.ok) return [...path, { op: target.name, args, row, state: r.state }]; }
        for (const o of order) for (const [row, args] of movesOf(s, o)) {
          const r = M.step(s, o.name, args, row); if (!r.ok) continue;
          const k = JSON.stringify(r.state); if (seen.has(k) || seen.size > 5000) continue;
          seen.add(k); next.push({ s: r.state, path: [...path, { op: o.name, args, row, state: r.state }] });
        }
      }
      frontier = next;
    }
    return null;
  };
  let state = M.initial(); const steps = [];
  for (const o of order) {
    if (steps.some(x => x.op === o.name) || steps.length >= maxSteps) continue;
    const path = pathTo(state, o);
    if (!path || steps.length + path.length > maxSteps) continue;
    for (const p of path) steps.push({ ...p, ok: true });
    state = path.at(-1).state;
  }
  // Text-injection probe through the first insert that accepts the payload as a text argument.
  for (const o of order.filter(o => o.row === null)) {
    const p = o.params.find(p => p.type.kind === 'text' && p.type.maxLength >= injection.length && p.type.minLength <= injection.length); if (!p) continue;
    const hit = combos.get(o.name).valid.map(a => ({ ...a, [p.name]: injection })).map(args => [args, M.step(state, o.name, args, null)]).find(([, r]) => r.ok);
    if (hit) { steps.push({ op: o.name, args: hit[0], row: null, state: hit[1].state, ok: true, injection: true }); state = hit[1].state; break; }
  }
  // One observable precondition rejection, if any is reachable from the final state.
  outer: for (const o of order) for (const [row, args] of movesOf(state, o)) {
    const r = M.step(state, o.name, args, row);
    if (!r.ok && r.reason === 'precondition') { steps.push({ op: o.name, args, row, state, ok: false, reason: r.reason }); break outer; }
  }
  return { steps, exercised: [...new Set(steps.filter(s => s.ok).map(s => s.op))], unexercised: m.operations.map(o => o.name).filter(n => !steps.some(s => s.ok && s.op === n)) };
}
