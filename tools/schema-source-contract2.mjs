// Source of the closed schemas for the PROPOSED profile aicl.contract/2 (ADR-009).
// Generated JSON is checked for drift in tests; edit this file, then run tools/generate-schemas.mjs.
const str = { type: 'string', minLength: 1 };
const text = max => ({ type: 'string', minLength: 1, maxLength: max });
// Code-facing names: safe as JavaScript identifiers and storage-key segments.
const name = { type: 'string', pattern: '^[a-z][a-zA-Z0-9]{0,31}$' };
const id = { type: 'string', pattern: '^[a-z][a-z0-9._:-]*$', maxLength: 128 };
const nodeId = { type: 'string', pattern: '^[a-z][a-zA-Z0-9._:-]*$', maxLength: 200 };
const hash = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const nullableHash = { anyOf: [hash, { type: 'null' }] };
const revision = { type: 'integer', minimum: 1, maximum: 9007199254740991 };
const count = { type: 'integer', minimum: 0, maximum: 9007199254740991 };
const small = { type: 'integer', minimum: -1000000000, maximum: 1000000000 };
const length = { type: 'integer', minimum: 0, maximum: 10000 };
const ref = n => ({ $ref: `#/$defs/${n}` });
const v1 = n => ({ $ref: `urn:aicl:vnext:1#/$defs/${n}` });
const en = (...values) => ({ enum: values });
const list = (items, minItems = 0, maxItems = 64) => ({ type: 'array', items, uniqueItems: true, minItems, maxItems });
const tuple = n => ({ type: 'array', items: ref('Expr'), minItems: n, maxItems: n });
const obj = properties => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const one = (key, schema) => obj({ [key]: schema });
const lifetime = en('none', 'session', 'persistent');
const classification = en('public', 'personal', 'sensitive');
const quantifier = body => obj({ in: name, as: name, [body]: ref('Expr') });
export const mechanisms = ['contract-check/2', 'bounded-model-check/2', 'owned-template/2', 'differential-test/2', 'node-test/2', 'browser-test/2'];
export const kinds = ['Requirement', 'Goal', 'Policy', 'Data', 'Field', 'State', 'Effect', 'Binding', 'Capability', 'Invariant', 'Target', 'TrustBoundary', 'Test', 'ProofObligation', 'Artifact', 'ProvenanceReference'];
export const statuses = ['PROVEN', 'VERIFIED_BY_STATIC_ANALYSIS', 'VERIFIED_BY_TEST', 'ASSUMPTION', 'UNVERIFIED', 'FAILED'];
export const binaryOperators = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'add', 'sub', 'implies'];
export const defs = {
  Type: { oneOf: [
    obj({ kind: { const: 'text' }, minLength: length, maxLength: { ...length, minimum: 1 } }),
    obj({ kind: { const: 'bool' } }),
    obj({ kind: { const: 'int' }, min: small, max: small }),
    obj({ kind: { const: 'enum' }, values: list(name, 1, 32) })
  ] },
  Expr: { oneOf: [
    one('lit', { anyOf: [{ type: 'string', maxLength: 10000 }, { type: 'boolean' }, small] }),
    one('param', name),
    one('get', { type: 'array', items: name, minItems: 2, maxItems: 2 }),
    one('not', ref('Expr')), one('len', ref('Expr')), one('trim', ref('Expr')),
    one('and', { type: 'array', items: ref('Expr'), minItems: 2, maxItems: 16 }),
    one('or', { type: 'array', items: ref('Expr'), minItems: 2, maxItems: 16 }),
    ...binaryOperators.map(k => one(k, tuple(2))),
    one('if', tuple(3)),
    one('count', quantifier('where')), one('all', quantifier('holds')), one('any', quantifier('holds'))
  ] },
  Field: obj({ name, label: text(80), type: ref('Type'), classification }),
  Entity: obj({ name, anchor: id, label: text(80), fields: list(ref('Field'), 1, 16) }),
  StateDecl: obj({ name, anchor: id, label: text(80), entity: name, maxItems: { type: 'integer', minimum: 1, maximum: 10000 }, lifetime }),
  Param: obj({ name, label: text(120), type: ref('Type'), classification }),
  Assign: obj({ field: name, value: ref('Expr') }),
  Effect: { oneOf: [
    obj({ kind: { const: 'insert' }, into: name, assign: list(ref('Assign'), 1, 16) }),
    obj({ kind: { const: 'update' }, assign: list(ref('Assign'), 1, 16) }),
    obj({ kind: { const: 'remove' } }),
    obj({ kind: { const: 'removeWhere' }, from: name, as: name, where: ref('Expr') })
  ] },
  Operation: obj({ name, anchor: id, label: text(40), row: { anyOf: [name, { type: 'null' }] }, params: list(ref('Param'), 0, 8), requires: ref('Expr'), effect: ref('Effect') }),
  Invariant: obj({ id, label: text(200), holds: ref('Expr') }),
  Requirement: obj({ id, goal: id, label: text(200), covers: list(name, 1, 64) }),
  Policies: obj({ network: { const: 'deny' }, secrets: { const: 'deny' }, retention: obj({ public: lifetime, personal: lifetime, sensitive: lifetime }) }),
  ICC: obj({ profile: { const: 'aicl.contract/2' }, id, title: text(80), revision, parent: nullableHash, snapshot: hash, target: { const: 'web.offline' },
    entities: list(ref('Entity'), 1, 16), state: list(ref('StateDecl'), 1, 8), operations: list(ref('Operation'), 1, 32),
    invariants: list(ref('Invariant'), 0, 32), requirements: list(ref('Requirement'), 1, 32), policies: ref('Policies') }),
  ApprovalEnvelope: v1('ApprovalEnvelope'),
  WKGSnapshot: v1('WKGSnapshot'),
  ArtifactManifest: v1('ArtifactManifest'),
  Node: obj({ id: nodeId, kind: en(...kinds), anchor: { anyOf: [id, { type: 'null' }] }, label: str, refs: list(nodeId, 0, 512) }),
  Edge: obj({ id: nodeId, relation: en('depends_on', 'jointly_requires'), sources: list(nodeId, 1, 512), targets: list(nodeId, 1, 512) }),
  SHG: obj({ version: { const: '2' }, icc: hash, snapshot: hash, nodes: list(ref('Node'), 1, 4096), edges: list(ref('Edge'), 0, 4096) }),
  SemanticDiff: obj({ from: hash, to: hash, added: list(nodeId, 0, 4096), removed: list(nodeId, 0, 4096), changed: list(nodeId, 0, 4096), affected: list(nodeId, 0, 4096) }),
  ModelCheckReport: obj({ contract: hash, maxDepth: count, depthCompleted: count, scopeItems: count, states: count, transitions: count, truncated: { type: 'boolean' }, fixpoint: { type: 'boolean' },
    inductiveItems: count, inductiveStates: count, inductiveTransitions: count, enabled: list(obj({ operation: name, accepted: count, rejected: count }), 0, 32),
    deadOperations: list(name, 0, 32), partialArguments: list(name, 0, 32) }),
  BuildGraph: obj({ version: { const: '2' }, actions: list(obj({ id: nodeId, operation: en('emit', 'differential-test', 'node-test', 'browser-test'), inputs: list(nodeId, 0, 64), dependencies: list(nodeId, 0, 64), outputs: list(str, 0, 64), key: hash }), 1, 64) }),
  ProofObligation: obj({ id: nodeId, proposition: str, subjects: list(nodeId, 1, 512), mandatory: { const: true }, mechanism: en(...mechanisms), model: str, assumptions: list(str) }),
  EvidenceRecord: obj({ obligation: nodeId, status: en(...statuses), mechanism: en(...mechanisms), checkerVersion: { const: '0.2.0' }, inputHash: hash, conditions: list(str, 1, 64), assumptions: list(str), evidenceHash: hash }),
  ReleaseDisposition: {
    ...obj({ icc: hash, profile: { const: 'aicl.contract/2' }, profileStatus: en('PROPOSED', 'ACCEPTED'), adr: { const: 'ADR-009' }, status: en('EXPERIMENTAL', 'RESEARCH_READY', 'REJECTED'), production: { const: false }, reasons: list(str), evidence: list(ref('EvidenceRecord')) }),
    // A proposed profile can never be research-ready: acceptance changes disposition, not evidence.
    if: { type: 'object', properties: { profileStatus: { const: 'PROPOSED' } }, required: ['profileStatus'] },
    then: { type: 'object', properties: { status: en('EXPERIMENTAL', 'REJECTED') } }
  },
  ProvenanceManifest: obj({ version: { const: '2' }, profile: { const: 'aicl.contract/2' }, icc: hash, snapshot: hash, shg: hash, modelCheck: hash, compiler: hash, schema: hash, toolchain: hash, artifacts: hash, approval: hash })
};
export const schema = { $schema: 'https://json-schema.org/draft/2020-12/schema', $id: 'urn:aicl:contract:2', $defs: defs };
