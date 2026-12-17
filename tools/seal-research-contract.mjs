// Development-only: seal and approve an aicl.contract/2 draft with the PUBLIC research fixture authority.
// Never imported by the compiler. Research approvals can only produce research/experimental dispositions (ADR-002).
// Usage: node tools/seal-research-contract.mjs examples/contracts/<app>/r<N>.icc.json
// Sealing (ADR-003) happens before approval: snapshot digest and parent digest are fixed, then the envelope is signed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { canonical, digest } from '../compiler/core.mjs';

const file = process.argv[2];
const match = file && /^r(\d+)\.icc\.json$/.exec(path.basename(file));
if (!match) { console.error('usage: node tools/seal-research-contract.mjs <dir>/r<N>.icc.json'); process.exit(2); }
const dir = path.dirname(file), revision = Number(match[1]);
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const write = (p, x) => fs.writeFileSync(p, JSON.stringify(x, null, 2) + '\n');
const icc = read(file);
icc.revision = revision;
icc.snapshot = digest(read(path.join(dir, 'snapshot.json')));
icc.parent = revision === 1 ? null : digest(read(path.join(dir, `r${revision - 1}.icc.json`)));
write(file, icc);
const fixture = name => new URL(`../tests/fixtures/${name}`, import.meta.url);
const privateKey = fs.readFileSync(fixture('research-private.pem'), 'utf8');
const trust = JSON.parse(fs.readFileSync(fixture('research-trust.json'), 'utf8'));
const envelope = { algorithm: 'Ed25519', authority: trust.authority, scope: trust.scope, icc: digest(icc), revision: icc.revision, parent: icc.parent, notBefore: 1788998400, expires: 2104531200 };
envelope.signature = crypto.sign(null, Buffer.from(canonical(envelope)), privateKey).toString('base64');
write(path.join(dir, `r${revision}.approval.json`), envelope);
console.log(JSON.stringify({ sealed: file, icc: envelope.icc, parent: icc.parent, authority: trust.authority, scope: trust.scope }));
