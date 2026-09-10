// Source of the closed profile schemas; generated JSON is checked for drift in tests.
export const str = { type: 'string', minLength: 1 };
const id = { type: 'string', pattern: '^[a-z][a-z0-9._:-]*$' };
const hash = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const integer = { type: 'integer', minimum: 1, maximum: 9007199254740991 };
const arr = items => ({ type: 'array', items, uniqueItems: true });
const ref = name => ({ $ref: `#/$defs/${name}` });
const en = (...values) => ({ enum: values });
const obj = properties => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const nullableHash = { anyOf: [hash, { type: 'null' }] };
export const kinds = ['Requirement','Goal','Constraint','Policy','Capability','Binding','Effect','Permission','Data','DataFlow','State','Actor','TrustBoundary','Target','Test','ProofObligation','Artifact','ProvenanceReference'];
export const statuses = ['PROVEN','VERIFIED_BY_STATIC_ANALYSIS','VERIFIED_BY_TEST','ASSUMPTION','UNVERIFIED','FAILED'];
export const defs = {
  Requirement: obj({ id, goal: id, capability: id, acceptance: en('create-toggle-delete','restore-on-reload') }),
  ICC: obj({ profile: { const: 'aicl.offline-todo/1' }, id, revision: integer, parent: nullableHash, snapshot: hash, target: { const: 'web.offline' }, requirements: { ...arr(ref('Requirement')), minItems: 2, maxItems: 2 }, policies: obj({ network: { const: 'deny' }, secrets: { const: 'deny' }, storage: en('persistent','session') }) }),
  ApprovalEnvelope: obj({ algorithm: { const: 'Ed25519' }, authority: id, scope: { const: 'research-build' }, icc: hash, revision: integer, parent: nullableHash, notBefore: integer, expires: integer, signature: { type: 'string', pattern: '^[A-Za-z0-9+/]{86}==$' } }),
  WKGSnapshot: obj({ version: { const: '1' }, anchors: arr(obj({ id, type: en('Goal','Capability','Policy','State','Entity','Effect'), meaning: str })) }),
  Effect: obj({ id, kind: en('state','storage','network'), lifetime: en('none','persistent','session'), anchor: id }),
  CapabilityContract: obj({ id, anchor: id, goal: id, effects: arr(id), acceptance: en('create-toggle-delete','restore-on-reload') }),
  CapabilityBinding: obj({ id, capability: id, target: { const: 'web.offline' }, adapter: { const: 'offline-web/1' }, effects: arr(id), secretRefs: { ...arr(id), maxItems: 0 } }),
  RuntimeGrant: obj({ id, binding: id, effects: arr(id), actor: { const: 'actor.browser' }, scope: { const: 'research-browser-origin' } }),
  Node: obj({ id, kind: en(...kinds), anchor: { anyOf: [id, { type: 'null' }] }, label: str, refs: arr(id) }),
  Edge: obj({ id, relation: en('depends_on','jointly_requires'), sources: { ...arr(id), minItems: 1 }, targets: { ...arr(id), minItems: 1 } }),
  SHG: obj({ version: { const: '1' }, icc: hash, snapshot: hash, nodes: arr(ref('Node')), edges: arr(ref('Edge')) }),
  ProofObligation: obj({ id, proposition: str, subjects: { ...arr(id), minItems: 1 }, mandatory: { const: true }, mechanism: en('schema-and-effects/1','owned-template/1','node-test/1','browser-test/1'), model: str, assumptions: arr(str) }),
  EvidenceRecord: obj({ obligation: id, status: en(...statuses), mechanism: str, checkerVersion: { const: '0.1.0' }, inputHash: hash, conditions: { ...arr(str), minItems: 1 }, assumptions: arr(str), evidenceHash: hash }),
  BindingPlan: obj({ icc: hash, bindings: arr(ref('CapabilityBinding')), grants: arr(ref('RuntimeGrant')) }),
  BuildGraph: obj({ version: { const: '1' }, actions: arr(obj({ id, operation: en('emit','node-test','browser-test','verify'), inputs: arr(id), dependencies: arr(id), outputs: arr(str), key: hash })) }),
  ArtifactRecord: obj({ path: str, hash, action: id, origins: { ...arr(id), minItems: 1 } }),
  ArtifactManifest: obj({ version: { const: '1' }, icc: hash, files: arr(ref('ArtifactRecord')) }),
  ProvenanceManifest: obj({ version: { const: '1' }, icc: hash, snapshot: hash, shg: hash, compiler: hash, registry: hash, schema: hash, toolchain: hash, artifacts: hash, approval: hash }),
  SemanticDiff: obj({ from: hash, to: hash, added: arr(id), removed: arr(id), changed: arr(id), affected: arr(id) }),
  PatchProposal: obj({ base: hash, next: hash, parent: hash, allowedChanges: { const: 'storage-lifetime-only' }, observation: str }),
  ReleaseDisposition: obj({ icc: hash, status: en('RESEARCH_READY','REJECTED'), production: { const: false }, reasons: arr(str), evidence: arr(ref('EvidenceRecord')) })
};
export const schema = { $schema: 'https://json-schema.org/draft/2020-12/schema', $id: 'urn:aicl:vnext:1', $defs: defs };
