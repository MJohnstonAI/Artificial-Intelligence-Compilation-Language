import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { ROOT, read, validate, check, digest, bytesHash, verifyApproval, unique, canonical } from './core.mjs';
import { resolve, makeGraph, semanticDiff } from './semantic.mjs';
import { emit, STATIC } from './adapter.mjs';
import { browserCheck } from './browser-check.mjs';
const root=fileURLToPath(ROOT);
export const SOURCE=[...STATIC,'storage.mjs','storage.test.mjs','package.json'];
const json=x=>JSON.stringify(x,null,2)+'\n';
export function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{const p=path.join(dir,e.name);check(!fs.lstatSync(p).isSymbolicLink(),'SYMLINK',p);return e.isDirectory()?walk(p):[p];});}
export function safeOutput(dir){
  const absolute=path.resolve(dir),base=path.join(root,'output');
  check(absolute.startsWith(base+path.sep),'PATH_ESCAPE','output must be beneath repository output/');
  let current=absolute;while(current!==path.dirname(current)){if(fs.existsSync(current))check(!fs.lstatSync(current).isSymbolicLink(),'SYMLINK',current);current=path.dirname(current);}
  return absolute;
}
export function safeFile(dir,name){check(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name)&&!name.includes('..'),'PATH_ESCAPE',name);return path.join(dir,name);}
export function validateBuildGraph(graph){validate('BuildGraph',graph);unique(graph.actions,'actions');const map=new Map(graph.actions.map(a=>[a.id,a]));const outputs=new Set();const done=new Set(),active=new Set();
 const visit=id=>{check(map.has(id),'DANGLING',id);check(!active.has(id),'BUILD_CYCLE',id);if(done.has(id))return;active.add(id);for(const d of map.get(id).dependencies)visit(d);active.delete(id);done.add(id);};
 for(const a of graph.actions){for(const p of a.outputs){safeFile('',p);check(!outputs.has(p),'OWNERSHIP',p);outputs.add(p);}visit(a.id);}return true;
}
// Identity of everything besides the contract that can change emitted bytes: all compiler code, Node, platform, locked dependencies.
export function toolchainIdentity(){
 const toolchain={node:process.version,platform:process.platform,arch:process.arch,dependencies:read('package-lock.json')};
 const compilerFiles=walk(path.join(root,'compiler')).sort().map(p=>({path:path.relative(root,p).replaceAll('\\','/'),hash:bytesHash(fs.readFileSync(p))}));
 return {toolchain,compiler:digest(compilerFiles)};
}
export function compile(icc,snapshot,envelope,trust,parent=null){
 verifyApproval(icc,snapshot,envelope,trust,undefined,parent);
 const registry=read('registry/offline.json'),plan=resolve(icc,snapshot,registry),graph=makeGraph(icc,snapshot,plan);
 const {toolchain,compiler}=toolchainIdentity();
 const inputs={compiler,registry:digest(registry),schema:digest(read('spec/schemas/vnext/profile.schema.json')),toolchain:digest(toolchain)};
 const buildGraph={version:'1',actions:SOURCE.map(name=>({id:`emit.${name}`,operation:'emit',inputs:[name.startsWith('storage.')?`binding.storage.${icc.policies.storage}`:'binding.todo.manage'],dependencies:[],outputs:[name],key:digest({name,inputs,mode:name.startsWith('storage.')?icc.policies.storage:null})}))};
 buildGraph.actions.push({id:'check.node',operation:'node-test',inputs:['test.behavior','test.storage'],dependencies:SOURCE.map(p=>`emit.${p}`),outputs:[],key:digest({inputs,icc:digest(icc),kind:'node'})},{id:'check.browser',operation:'browser-test',inputs:['test.behavior','test.storage'],dependencies:SOURCE.map(p=>`emit.${p}`),outputs:[],key:digest({inputs,icc:digest(icc),kind:'browser'})});
 validateBuildGraph(buildGraph);
 const obligations=[['semantic','schema-and-effects/1','Approved finite profile, grounded references and allowed effects'],['source','owned-template/1','Sources match reviewed lowering rules'],['unit','node-test/1','Generated model and storage tests pass'],['browser','browser-test/1','Rendered UI create/toggle/delete/reload/storage lifetime and network denial checks pass']].map(([id,mechanism,proposition])=>validate('ProofObligation',{id:`proof.${id}`,proposition,subjects:['test.behavior','test.storage'],mandatory:true,mechanism,model:'offline-todo/1',assumptions:['Reviewed compiler, adapter, Node and browser are trusted; arbitrary external code is unsupported']}));
 return {icc,snapshot,envelope,plan,graph,toolchain,inputs,buildGraph,obligations};
}
export function releaseGate(icc,obligations,evidence,inputHash){
 const reasons=[];for(const e of evidence)validate('EvidenceRecord',e);
 check(new Set(evidence.map(e=>e.obligation)).size===evidence.length,'EVIDENCE','duplicate evidence');
 for(const o of obligations){const e=evidence.find(e=>e.obligation===o.id);const expected=o.mechanism.endsWith('test/1')?'VERIFIED_BY_TEST':'VERIFIED_BY_STATIC_ANALYSIS';if(!e||e.status!==expected||e.mechanism!==o.mechanism||e.inputHash!==inputHash)reasons.push(`Unsatisfied ${o.id}`);}
 return validate('ReleaseDisposition',{icc:digest(icc),status:reasons.length?'REJECTED':'RESEARCH_READY',production:false,reasons,evidence});
}
export function verifyOwned(dir,trust){
 safeOutput(dir);const actual=walk(dir).map(p=>path.relative(dir,p));
 check(actual.includes('artifact-manifest.json'),'OWNERSHIP','existing output has no manifest');
 const load=p=>JSON.parse(fs.readFileSync(path.join(dir,p),'utf8'));
 const manifest=validate('ArtifactManifest',load('artifact-manifest.json'));
 const extras=['artifact-manifest.json','provenance.json','release.json'];
 check(actual.sort().join() === [...manifest.files.map(f=>f.path),...extras].sort().join(),'OWNERSHIP','unexpected/missing generated file');
 for(const f of manifest.files){const p=safeFile(dir,f.path);check(bytesHash(fs.readFileSync(p))===f.hash,'TAMPER',f.path);}
 const prev=compile(load('icc.json'),load('snapshot.json'),load('approval.json'),trust,load('parent.json'));
 // Never trust a manifest rewritten alongside source: reconstruct the approved lowering.
 for(const [p,text] of Object.entries(emit(prev.graph,prev.plan)))check(fs.readFileSync(safeFile(dir,p),'utf8')===text,'TAMPER',p);
 check(manifest.icc===digest(prev.icc),'TAMPER','manifest contract');
 const provenance=validate('ProvenanceManifest',load('provenance.json'));check(provenance.artifacts===digest(manifest),'TAMPER','provenance manifest hash');
 return { ...prev,buildGraph:validate('BuildGraph',load('build-graph.json')),manifest };
}
export function verifyPatch(patch,base,next){validate('PatchProposal',patch);check(patch.base===digest(base)&&patch.parent===digest(base)&&patch.next===digest(next)&&next.parent===digest(base),'PATCH','stale base/lineage');
 const normalized=x=>({...x,revision:1,parent:null,requirements:x.requirements.map(r=>r.acceptance==='restore-on-reload'?{...r,capability:'storage.persistent'}:r),policies:{...x.policies,storage:'persistent'}});
 check(canonical(normalized(base))===canonical(normalized(next)),'PATCH','repair exceeds storage lifetime scope');return true;
}
export async function build({icc,snapshot,envelope,trust,parent=null,out,patch=null}){
 const start=performance.now();out=safeOutput(out);
 const compiled=compile(icc,snapshot,envelope,trust,parent);
 const previous=fs.existsSync(out)?verifyOwned(out,trust):null;
 if(previous && digest(previous.icc)!==digest(icc)){check(patch,'PATCH','revision update requires constrained patch');verifyPatch(patch,previous.icc,icc);}
 const priorKeys=new Map(previous?.buildGraph.actions.map(a=>[a.id,a.key])??[]);
 const regenerated=compiled.buildGraph.actions.filter(a=>a.operation==='emit'&&priorKeys.get(a.id)!==a.key).flatMap(a=>a.outputs);
 const generated=emit(compiled.graph,compiled.plan,regenerated);
 const stage=safeOutput(out+`.stage-${process.pid}-${Date.now()}`);fs.mkdirSync(stage,{recursive:true});
 try{
  const files={};for(const name of SOURCE)files[name]=generated[name]??fs.readFileSync(safeFile(out,name),'utf8');
  // Fresh lowering equality verifies cache reuse; benchmark also performs a separate full build.
  const fresh=emit(compiled.graph,compiled.plan);for(const name of SOURCE)check(files[name]===fresh[name],'CACHE','fresh lowering mismatch');
  const sourceHash=digest(Object.entries(files).map(([path,text])=>({path,hash:bytesHash(text)})));
  for(const [name,text] of Object.entries(files))fs.writeFileSync(safeFile(stage,name),text);
  const unit=spawnSync(process.execPath,['--permission',`--allow-fs-read=${stage}`,'--input-type=module','--eval',"await import('./model.test.mjs'); await import('./storage.test.mjs');"],{encoding:'utf8',timeout:30000,cwd:stage,env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH}});
  // Evidence records what was measured, not what was expected: count executed and failed cases.
  const passed=Number((unit.stdout.match(/(?:ℹ|#) pass (\d+)/)??[])[1]??NaN),failed=Number((unit.stdout.match(/(?:ℹ|#) fail (\d+)/)??[])[1]??NaN);
  check(unit.status===0&&failed===0&&passed>0,'UNIT_TEST',`${unit.stdout}\n${unit.stderr}`);
  const ui=await browserCheck(stage,icc.policies.storage);
  const inputHash=digest({icc:digest(icc),...compiled.inputs,sourceHash});
  const conditions={semantic:['Ajv 2020-12; finite nominal/effect policy checker'],source:['Exact equality with reviewed template lowering; no arbitrary source admitted'],unit:[`Node permission mode, read-only staging; ${passed} generated node:test cases passed`],browser:[`Chromium ${ui.browser}; ${ui.checks.join(', ')}; loopback static server; fresh isolated browser contexts`]};
  const evidence=compiled.obligations.map(o=>{const type=o.id.split('.')[1];return validate('EvidenceRecord',{obligation:o.id,status:['unit','browser'].includes(type)?'VERIFIED_BY_TEST':'VERIFIED_BY_STATIC_ANALYSIS',mechanism:o.mechanism,checkerVersion:'0.1.0',inputHash,conditions:conditions[type],assumptions:o.assumptions,evidenceHash:digest({obligation:o.id,inputHash,conditions:conditions[type],result:'passed'})});});
  const release=releaseGate(icc,compiled.obligations,evidence,inputHash);check(release.status==='RESEARCH_READY','RELEASE',release.reasons.join());
  const metadata={'icc.json':icc,'snapshot.json':snapshot,'approval.json':envelope,'parent.json':parent,'shg.json':compiled.graph,'binding-plan.json':compiled.plan,'obligations.json':compiled.obligations,'evidence.json':evidence,'build-graph.json':compiled.buildGraph,'toolchain-lock.json':compiled.toolchain,'policy-report.json':{scope:'finite declared effect model + browser CSP check',network:'deny',storage:icc.policies.storage,evidence:evidence.filter(e=>e.obligation==='proof.semantic'||e.obligation==='proof.browser')},'security-report.json':{production:false,arbitraryCodeAccepted:false,secretRefs:[],limitations:['No general source-level noninterference proof','Compiler host is not a hermetic OS sandbox','Fixture authority is public and research-only'],evidence:evidence.filter(e=>e.obligation==='proof.source')}};
  for(const [name,x] of Object.entries(metadata))files[name]=json(x);
  for(const [name,text] of Object.entries(files))fs.writeFileSync(safeFile(stage,name),text);
  const manifest=validate('ArtifactManifest',{version:'1',icc:digest(icc),files:Object.entries(files).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([name,text])=>({path:name,hash:bytesHash(text),action:SOURCE.includes(name)?`emit.${name}`:'compiler.metadata',origins:[SOURCE.includes(name)?`artifact.${name}`:'icc']}))});
  check(manifest.files.every(f=>f.origins.every(id=>compiled.graph.nodes.some(n=>n.id===id))),'PROVENANCE','missing origin');
  const provenance=validate('ProvenanceManifest',{version:'1',icc:digest(icc),snapshot:icc.snapshot,shg:digest(compiled.graph),...compiled.inputs,artifacts:digest(manifest),approval:digest(envelope)});
  for(const [name,x] of Object.entries({'artifact-manifest.json':manifest,'provenance.json':provenance,'release.json':release}))fs.writeFileSync(safeFile(stage,name),json(x));
  // Local promotion only after all checks. Existing tree retained as rollback snapshot.
  let backup=null;if(previous){backup=safeOutput(out+`.previous-${Date.now()}`);fs.renameSync(out,backup);}
  try{fs.renameSync(stage,out);}catch(error){if(backup)fs.renameSync(backup,out);throw error;}
  return {out,release:release.status,regenerated,sourceFiles:SOURCE.length,elapsedMs:performance.now()-start,sourceHash,artifactHash:digest(manifest),provenanceCompleteness:1,evidenceCoverage:1,compilerAgentCalls:0,compilerTokens:0,unitOutput:unit.stdout,browser:ui,backup,diff:previous?semanticDiff(previous.graph,compiled.graph):null};
 }catch(error){ // Retain failed staging for diagnosis; never touch the previous output.
  throw error;
 }
}
