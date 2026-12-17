// aicl.contract/2 expression language (PROPOSED, ADR-009).
// One closed, total, side-effect-free AST with four interpretations kept side by side so they can be
// reviewed together: static type, information-flow label, reference evaluation, JavaScript lowering.
// Totality: no recursion, no unbounded loops (quantifiers range over finite state), no partial operators.

export const CLASSES = ['public', 'personal', 'sensitive'];
export const LIFETIMES = ['none', 'session', 'persistent'];
const rank = c => CLASSES.indexOf(c);
export const join = (...labels) => labels.reduce((a, b) => (rank(b) > rank(a) ? b : a), 'public');
export const flowsTo = (from, to) => rank(from) <= rank(to);
export const lifetimeAtMost = (a, b) => LIFETIMES.indexOf(a) <= LIFETIMES.indexOf(b);
export const op = e => Object.keys(e)[0];
export const MAX_EXPR_NODES = 256;

// Static types: {kind:'text', literals?:string[]} | {kind:'bool'} | {kind:'int'} | {kind:'enum', values:string[]}
export const declaredType = t => (t.kind === 'enum' ? { kind: 'enum', values: [...t.values] } : { kind: t.kind });
const show = t => (t.kind === 'enum' ? `enum{${t.values.join('|')}}` : t.literals ? `text(${t.literals.map(x => JSON.stringify(x)).join('|')})` : t.kind);
const subset = (a, b) => a.every(x => b.includes(x));
const union = (a, b) => [...new Set([...a, ...b])];

export function assignable(src, dst) {
  if (dst.kind === 'enum') {
    if (src.kind === 'enum') return subset(src.values, dst.values) || `values ${src.values.filter(v => !dst.values.includes(v)).join(', ')} are not members of ${show(dst)}`;
    if (src.kind === 'text' && src.literals) return subset(src.literals, dst.values) || `${src.literals.filter(v => !dst.values.includes(v)).map(v => JSON.stringify(v)).join(', ')} is not a member of ${show(dst)}`;
    return `${show(src)} cannot be assigned to ${show(dst)}`;
  }
  return src.kind === dst.kind || `${show(src)} cannot be assigned to ${show(dst)}`;
}

function comparable(a, b) {
  if (a.kind === 'enum' && b.kind === 'enum') return a.values.some(v => b.values.includes(v)) || `${show(a)} and ${show(b)} share no value; comparison is constant`;
  if (a.kind === 'enum' || b.kind === 'enum') {
    const [e, t] = a.kind === 'enum' ? [a, b] : [b, a];
    if (t.kind === 'text' && t.literals) return subset(t.literals, e.values) || `${t.literals.filter(v => !e.values.includes(v)).map(v => JSON.stringify(v)).join(', ')} is not a member of ${show(e)}; comparison is constant`;
    return `cannot compare ${show(a)} with ${show(b)}`;
  }
  return a.kind === b.kind || `cannot compare ${show(a)} with ${show(b)}`;
}

function unify(a, b) {
  if (a.kind === 'enum' || b.kind === 'enum') {
    const values = x => (x.kind === 'enum' ? x.values : x.kind === 'text' && x.literals ? x.literals : null);
    const va = values(a), vb = values(b);
    return va && vb ? { kind: 'enum', values: union(va, vb) } : null;
  }
  if (a.kind !== b.kind) return null;
  if (a.kind === 'text') return a.literals && b.literals ? { kind: 'text', literals: union(a.literals, b.literals) } : { kind: 'text' };
  return a;
}

/**
 * Type-check and label an expression.
 * scope: { params: Map<name,{type,classification}>, vars: Map<var,entityName>, entities: Map<name,{fields:Map<name,field>}>, states: Map<name,stateDecl> }
 * Returns { type, label, reads:Set<'state'|'state.field'|'param:x'> } or null after reporting diagnostics.
 */
export function analyze(expr, scope, report, path) {
  let nodes = 0;
  const reads = new Set();
  const visit = (e, scope, path) => {
    if (++nodes > MAX_EXPR_NODES) { if (nodes === MAX_EXPR_NODES + 1) report('EXPR_SIZE', path, `expression exceeds ${MAX_EXPR_NODES} nodes`); return null; }
    const k = op(e), v = e[k], sub = (x, i, s = scope) => visit(x, s, `${path}/${k}${i === undefined ? '' : `/${i}`}`);
    const need = (r, want, i) => { if (!r) return false; if (r.type.kind !== want) { report('TYPE_MISMATCH', `${path}/${k}${i === undefined ? '' : `/${i}`}`, `${k} expects ${want}, found ${show(r.type)}`); return false; } return true; };
    const out = (type, ...parts) => ({ type, label: join(...parts.filter(Boolean).map(p => p.label)) });
    switch (k) {
      case 'lit': return { type: typeof v === 'string' ? { kind: 'text', literals: [v] } : typeof v === 'boolean' ? { kind: 'bool' } : { kind: 'int' }, label: 'public' };
      case 'param': {
        const p = scope.params.get(v);
        if (!p) { report('UNKNOWN_PARAM', `${path}/param`, `no parameter named ${JSON.stringify(v)} in this operation`); return null; }
        reads.add(`param:${v}`);
        return { type: declaredType(p.type), label: p.classification };
      }
      case 'get': {
        const [name, field] = v, entity = scope.vars.get(name);
        if (!entity) { report('UNKNOWN_VAR', `${path}/get/0`, name === 'item' ? '"item" is only bound in row operations' : `variable ${JSON.stringify(name)} is not bound here`); return null; }
        const f = scope.entities.get(entity).fields.get(field);
        if (!f) { report('UNKNOWN_FIELD', `${path}/get/1`, `entity ${entity} has no field ${JSON.stringify(field)}`); return null; }
        reads.add(`${entity}.${field}`);
        return { type: declaredType(f.type), label: f.classification };
      }
      case 'not': { const r = sub(v); return need(r, 'bool') ? out({ kind: 'bool' }, r) : null; }
      case 'and': case 'or': { const rs = v.map((x, i) => sub(x, i)); return rs.every((r, i) => need(r, 'bool', i)) ? out({ kind: 'bool' }, ...rs) : null; }
      case 'implies': { const rs = v.map((x, i) => sub(x, i)); return rs.every((r, i) => need(r, 'bool', i)) ? out({ kind: 'bool' }, ...rs) : null; }
      case 'eq': case 'ne': {
        const [a, b] = v.map((x, i) => sub(x, i)); if (!a || !b) return null;
        const ok = comparable(a.type, b.type);
        if (ok !== true) { report(ok.includes('member') ? 'ENUM_VALUE' : 'TYPE_MISMATCH', `${path}/${k}`, ok); return null; }
        return out({ kind: 'bool' }, a, b);
      }
      case 'lt': case 'le': case 'gt': case 'ge': { const rs = v.map((x, i) => sub(x, i)); return rs.every((r, i) => need(r, 'int', i)) ? out({ kind: 'bool' }, ...rs) : null; }
      case 'add': case 'sub': { const rs = v.map((x, i) => sub(x, i)); return rs.every((r, i) => need(r, 'int', i)) ? out({ kind: 'int' }, ...rs) : null; }
      case 'len': { const r = sub(v); return need(r, 'text') ? out({ kind: 'int' }, r) : null; }
      case 'trim': { const r = sub(v); return need(r, 'text') ? out(r.type.literals ? { kind: 'text', literals: r.type.literals.map(x => x.trim()) } : { kind: 'text' }, r) : null; }
      case 'if': {
        const [c, a, b] = v.map((x, i) => sub(x, i)); if (!c || !a || !b || !need(c, 'bool', 0)) return null;
        const t = unify(a.type, b.type);
        if (!t) { report('TYPE_MISMATCH', `${path}/if`, `branches have incompatible types ${show(a.type)} and ${show(b.type)}`); return null; }
        return out(t, c, a, b);
      }
      case 'count': case 'all': case 'any': {
        const state = scope.states.get(v.in);
        if (!state) { report('UNKNOWN_STATE', `${path}/${k}/in`, `no state named ${JSON.stringify(v.in)}`); return null; }
        if (scope.vars.has(v.as) || scope.params.has(v.as)) { report('SHADOWED_VAR', `${path}/${k}/as`, `${JSON.stringify(v.as)} is already bound`); return null; }
        reads.add(v.in);
        const inner = { ...scope, vars: new Map([...scope.vars, [v.as, state.entity]]) };
        const body = k === 'count' ? 'where' : 'holds';
        const r = visit(v[body], inner, `${path}/${k}/${body}`);
        return need(r, 'bool') ? out(k === 'count' ? { kind: 'int' } : { kind: 'bool' }, r) : null;
      }
      default: report('UNKNOWN_EXPR', path, `unsupported expression ${JSON.stringify(k)}`); return null;
    }
  };
  const result = visit(expr, scope, path);
  return result && { ...result, reads };
}

// Reference semantics. env: { args, vars: {name: record}, state }
export function evaluate(e, env) {
  const k = op(e), v = e[k], ev = x => evaluate(x, env);
  switch (k) {
    case 'lit': return v;
    case 'param': return env.args[v];
    case 'get': return env.vars[v[0]][v[1]];
    case 'not': return !ev(v);
    case 'and': return v.every(ev);
    case 'or': return v.some(ev);
    case 'implies': return !ev(v[0]) || ev(v[1]);
    case 'eq': return ev(v[0]) === ev(v[1]);
    case 'ne': return ev(v[0]) !== ev(v[1]);
    case 'lt': return ev(v[0]) < ev(v[1]);
    case 'le': return ev(v[0]) <= ev(v[1]);
    case 'gt': return ev(v[0]) > ev(v[1]);
    case 'ge': return ev(v[0]) >= ev(v[1]);
    case 'add': return ev(v[0]) + ev(v[1]);
    case 'sub': return ev(v[0]) - ev(v[1]);
    case 'len': return ev(v).length;
    case 'trim': return ev(v).trim();
    case 'if': return ev(v[0]) ? ev(v[1]) : ev(v[2]);
    case 'count': case 'all': case 'any': {
      const bound = x => ({ ...env, vars: { ...env.vars, [v.as]: x } });
      const rows = env.state[v.in];
      if (k === 'count') return rows.filter(x => evaluate(v.where, bound(x))).length;
      return k === 'all' ? rows.every(x => evaluate(v.holds, bound(x))) : rows.some(x => evaluate(v.holds, bound(x)));
    }
  }
  throw new Error(`unsupported expression ${k}`);
}

// Lowering to a JavaScript expression. Names are schema-restricted to /^[a-z][a-zA-Z0-9]{0,31}$/ and
// reserved words are rejected by the checker, so they are safe in `v_<name>`; every key and literal
// is emitted through JSON.stringify, so contract text can never become code.
export function lower(e) {
  const k = op(e), v = e[k], q = JSON.stringify;
  const bin = sym => `(${lower(v[0])} ${sym} ${lower(v[1])})`;
  switch (k) {
    case 'lit': return q(v);
    case 'param': return `a[${q(v)}]`;
    case 'get': return `${v[0] === 'item' ? 'item' : `v_${v[0]}`}[${q(v[1])}]`;
    case 'not': return `(!${lower(v)})`;
    case 'and': return `(${v.map(lower).join(' && ')})`;
    case 'or': return `(${v.map(lower).join(' || ')})`;
    case 'implies': return `(!${lower(v[0])} || ${lower(v[1])})`;
    case 'eq': return bin('===');
    case 'ne': return bin('!==');
    case 'lt': return bin('<');
    case 'le': return bin('<=');
    case 'gt': return bin('>');
    case 'ge': return bin('>=');
    case 'add': return bin('+');
    case 'sub': return bin('-');
    case 'len': return `${lower(v)}.length`;
    case 'trim': return `${lower(v)}.trim()`;
    case 'if': return `(${lower(v[0])} ? ${lower(v[1])} : ${lower(v[2])})`;
    case 'count': return `s[${q(v.in)}].filter((v_${v.as}) => ${lower(v.where)}).length`;
    case 'all': return `s[${q(v.in)}].every((v_${v.as}) => ${lower(v.holds)})`;
    case 'any': return `s[${q(v.in)}].some((v_${v.as}) => ${lower(v.holds)})`;
  }
  throw new Error(`unsupported expression ${k}`);
}
