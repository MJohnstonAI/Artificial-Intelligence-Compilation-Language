import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { read, canonical,digest,validate,verifyApproval,omit } from '../compiler/core.mjs';
import { resolve,makeGraph,validateGraph,explain,impact,semanticDiff } from '../compiler/semantic.mjs';
import { compile, releaseGate, safeOutput,safeFile,validateBuildGraph,verifyPatch } from '../compiler/build.mjs';
import { schema } from '../tools/schema-source.mjs';
const a=read('examples/todo/persistent.icc.json'), f=read('examples/todo/session.icc.json'),w=read('examples/todo/snapshot.json'),approval=read('examples/todo/persistent.approval.json'),trust=read('tests/fixtures/research-trust.json');
const copy=x=>structuredClone(x);
const c=()=>compile(a,w,approval,trust);
const bad=(fn,code)=>assert.throws(fn,e=>e.code===code);
test('normative generated schema matches source',()=>assert.deepEqual(read('spec/schemas/vnext/profile.schema.json'),schema));
test('canonical vectors: ordering, whitespace, numeric forms, Unicode, nested, arrays, absence',()=>{
 assert.equal(canonical(JSON.parse('{ "b": [1.0, {"é":"界"}], "a": -0 }')),canonical({a:0,b:[1,{é:'界'}]}));
 assert.equal(canonical({b:1,a:2}),'{"a":2,"b":1}');assert.equal(digest({a:1}),digest(JSON.parse('{"a":1e0}')));
 assert.notEqual(digest({a:1}),digest({a:2}));assert.notEqual(digest({}),digest({x:null}));assert.notEqual(digest([1,2]),digest([2,1]));assert.notEqual(digest('é'),digest('e\u0301'));
 bad(()=>canonical({a:undefined}),'CANONICAL');bad(()=>canonical(NaN),'CANONICAL');bad(()=>canonical('\ud800'),'CANONICAL');
});
test('valid research approval and valid parent lineage',()=>{assert.equal(verifyApproval(a,w,approval,trust),true);assert.equal(verifyApproval(f,w,read('examples/todo/session.approval.json'),trust,undefined,a),true);});
for(const [name,change,code] of [
 ['corrupted signature',e=>e.signature='A'.repeat(86)+'==','SIGNATURE'],
 ['wrong issuer',e=>e.authority='attacker','AUTHORITY'],
 ['wrong scope',e=>e.scope='production','SCHEMA'],
 ['wrong revision',e=>e.revision=9,'APPROVAL_CONTENT'],
 ['wrong parent',e=>e.parent='a'.repeat(64),'APPROVAL_CONTENT'],
 ['stale',e=>e.expires=1788998401,'STALE_APPROVAL']])test(name,()=>{const e=copy(approval);change(e);bad(()=>verifyApproval(a,w,e,trust),code);});
test('changed sealed ICC and unapproved policy rejected',()=>{const x=copy(a);x.policies.storage='session';bad(()=>verifyApproval(x,w,approval,trust),'APPROVAL_CONTENT');x.policies.network='allow';bad(()=>verifyApproval(x,w,approval,trust),'SCHEMA');});
test('changed WKG snapshot rejected',()=>{const x=copy(w);x.anchors[0].meaning='changed';bad(()=>verifyApproval(a,x,approval,trust),'SNAPSHOT_HASH');});
test('parent record mismatch rejected',()=>bad(()=>verifyApproval(f,w,read('examples/todo/session.approval.json'),trust,undefined,{...a,id:'wrong'}),'LINEAGE'));
test('unknown semantics and unsupported target rejected',()=>{bad(()=>validate('ICC',{...a,extra:'secret'}),'SCHEMA');bad(()=>validate('ICC',{...a,target:'android'}),'SCHEMA');bad(()=>validate('Node',{id:'x',kind:'Unknown',anchor:null,label:'x',refs:[]}),'SCHEMA');});
test('unknown nominal goal rejected even with a valid snapshot hash',()=>{const x=copy(a);x.requirements[0].goal='goal.unknown';bad(()=>resolve(x,w),'TYPE');});
test('undeclared capability rejected',()=>{const x=copy(a);x.requirements[0].capability='camera.capture';bad(()=>resolve(x,w),'CAPABILITY');});
test('binding expansion, network, secret embedding rejected',()=>{const r=read('registry/offline.json');r.bindings[0].effects.push('network.http');bad(()=>resolve(a,w,r),'EFFECT');const s=read('registry/offline.json');s.bindings[0].secretRefs=['production.key'];bad(()=>resolve(a,w,s),'SCHEMA');const n=read('registry/offline.json');n.effects[0].kind='network';bad(()=>resolve(a,w,n),'NETWORK');});
test('storage provider violates lifetime',()=>{const r=read('registry/offline.json');r.effects[1].lifetime='session';bad(()=>resolve(a,w,r),'POLICY');});
test('graph endpoints, duplicate nodes and joint arity rejected',()=>{const g=c().graph;g.nodes[0].refs=['no.node'];bad(()=>validateGraph(g,w),'DANGLING');const h=c().graph;h.nodes.push({...h.nodes[0],label:"duplicate ID"});bad(()=>validateGraph(h,w),'DUPLICATE');const j=c().graph;j.edges.at(-1).targets=['policy.offline'];bad(()=>validateGraph(j,w),'HYPEREDGE');});
test('graph explain reaches requirement and ICC; impact includes removals but leaves UI alone',()=>{const ca=c();assert(explain(ca.graph,'permission.effect.persistent').some(n=>n.id==='req.storage'));assert(explain(ca.graph,'artifact.storage.mjs').some(n=>n.id==='icc'));const cf=compile(f,w,read('examples/todo/session.approval.json'),trust,a);const d=semanticDiff(ca.graph,cf.graph);assert(d.removed.includes('effect.persistent'));assert(d.added.includes('effect.session'));assert(d.affected.includes('artifact.storage.mjs'));assert(!d.affected.includes('artifact.ui.mjs'));});
test('missing evidence, UNKNOWN, assumption and incompatible mechanism cannot pass release',()=>{const x=c();for(const status of ['UNVERIFIED','ASSUMPTION','FAILED','PROVEN']){const evidence=x.obligations.map(o=>({obligation:o.id,status,mechanism:o.mechanism,checkerVersion:'0.1.0',inputHash:digest(a),conditions:['test'],assumptions:[],evidenceHash:digest(a)}));assert.equal(releaseGate(a,x.obligations,evidence,digest(a)).status,'REJECTED');}assert.equal(releaseGate(a,x.obligations,[],digest(a)).status,'REJECTED');});
test('build vocabulary, cycle and path ownership',()=>{const g=c().buildGraph;g.actions[0].operation='shell';bad(()=>validateBuildGraph(g),'SCHEMA');const h=c().buildGraph;h.actions[0].dependencies=[h.actions[0].id];bad(()=>validateBuildGraph(h),'BUILD_CYCLE');bad(()=>safeOutput('../outside'),'PATH_ESCAPE');bad(()=>safeFile('output','../secret'),'PATH_ESCAPE');});
test('offline EIF is scoped and tied to approved lineage',()=>{const p={base:digest(a),next:digest(f),parent:digest(a),allowedChanges:'storage-lifetime-only',observation:'Storage change'};assert(verifyPatch(p,a,f));bad(()=>verifyPatch({...p,base:'a'.repeat(64)},a,f),'PATCH');const x={...f,id:'app.other'};bad(()=>verifyPatch({...p,next:digest(x)},a,x),'PATCH');});
test('all user-required record types have closed schemas',()=>{for(const type of ['ICC','ApprovalEnvelope','WKGSnapshot','Requirement','SHG','CapabilityContract','CapabilityBinding','Effect','RuntimeGrant','ProofObligation','EvidenceRecord','BindingPlan','BuildGraph','ArtifactManifest','ProvenanceManifest','SemanticDiff','PatchProposal','ReleaseDisposition'])assert.equal(schema.$defs[type].additionalProperties,false,type);});

