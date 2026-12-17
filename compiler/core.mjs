import fs from 'node:fs';
import crypto from 'node:crypto';
import canonicalize from 'canonicalize';
import Ajv from 'ajv/dist/2020.js';

export const ROOT = new URL('../', import.meta.url);
export const read = path => JSON.parse(fs.readFileSync(new URL(path, ROOT), 'utf8'));
export const schema = read('spec/schemas/vnext/profile.schema.json');
export const contractSchema = read('spec/schemas/vnext/contract-2.schema.json');
const ajv = new Ajv({ strict: true, allErrors: true });
ajv.addSchema(schema);
ajv.addSchema(contractSchema);
export class CompileError extends Error { constructor(code, detail, diagnostics = null) { super(`${code}: ${detail}`); this.code = code; if (diagnostics) this.diagnostics = diagnostics; } }
export function check(ok, code, detail) { if (!ok) throw new CompileError(code, detail); }
// Structured schema errors (JSON pointer paths) for diagnostics that must be reported all at once.
export function schemaErrors(name, value, id = 'urn:aicl:vnext:1') {
  const fn = ajv.getSchema(`${id}#/$defs/${name}`);
  check(fn, 'SCHEMA', `unknown record type ${name}`);
  return fn(value) ? [] : fn.errors.map(e => ({ path: e.instancePath || '/', keyword: e.keyword, message: e.message }));
}
export function validate(name, value, id = 'urn:aicl:vnext:1') {
  const fn = ajv.getSchema(`${id}#/$defs/${name}`);
  check(fn && fn(value), 'SCHEMA', `${name}: ${ajv.errorsText(fn?.errors)}`);
  return value;
}
function jsonDomain(x) {
  if (typeof x === 'number') check(Number.isFinite(x) && Math.abs(x) <= Number.MAX_SAFE_INTEGER, 'CANONICAL', 'unsupported number');
  else if (typeof x === 'string') check(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(x), 'CANONICAL', 'unpaired surrogate');
  else if (Array.isArray(x)) x.forEach(jsonDomain);
  else if (x && typeof x === 'object') { check(Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null, 'CANONICAL', 'plain JSON only'); for (const [k,v] of Object.entries(x)) { jsonDomain(k); jsonDomain(v); } }
  else check(x === null || typeof x === 'boolean', 'CANONICAL', 'non-JSON value');
}
export function canonical(x) { jsonDomain(x); return canonicalize(x); }
export const digest = x => crypto.createHash('sha256').update(canonical(x)).digest('hex');
export const bytesHash = x => crypto.createHash('sha256').update(x).digest('hex');
export const omit = (x,key) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== key));
export function verifyApproval(icc, snapshot, envelope, trust, now = Math.floor(Date.now()/1000), parent = null) {
  validate('ICC', icc);
  return verifyApprovalCore(icc, snapshot, envelope, trust, now, parent);
}
// Profile-independent approval semantics (ADR-002, ADR-003). Callers first validate the ICC against its own profile schema.
export function verifyApprovalCore(icc, snapshot, envelope, trust, now = Math.floor(Date.now()/1000), parent = null) {
  validate('WKGSnapshot', snapshot); validate('ApprovalEnvelope', envelope);
  check(digest(snapshot) === icc.snapshot, 'SNAPSHOT_HASH', 'sealed WKG changed');
  check(envelope.icc === digest(icc) && envelope.revision === icc.revision && envelope.parent === icc.parent, 'APPROVAL_CONTENT', 'contract/revision/parent mismatch');
  check(envelope.scope === 'research-build' && trust.scope === envelope.scope && trust.authority === envelope.authority, 'AUTHORITY', 'untrusted issuer or scope');
  check(now >= envelope.notBefore && now < envelope.expires && envelope.expires > envelope.notBefore, 'STALE_APPROVAL', 'approval not current');
  check(crypto.verify(null, Buffer.from(canonical(omit(envelope,'signature'))), trust.publicKey, Buffer.from(envelope.signature,'base64')), 'SIGNATURE', 'invalid approval');
  if (icc.revision === 1) check(icc.parent === null && parent === null, 'LINEAGE', 'initial contract must have no parent');
  else check(parent && icc.parent === digest(parent) && icc.id === parent.id && icc.revision === parent.revision + 1, 'LINEAGE', 'missing or mismatched parent');
  return true;
}
export function unique(records, label) { check(new Set(records.map(x=>x.id)).size === records.length, 'DUPLICATE', label); }
