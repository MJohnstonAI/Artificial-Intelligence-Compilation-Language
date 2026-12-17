#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { build, compile, verifyOwned } from './build.mjs';
import { explain,impact,semanticDiff } from './semantic.mjs';
import { digest, read, check } from './core.mjs';
import { analyzeContract, compileContract, buildContract, verifyContractOutput } from './contract/build.mjs';
import { contractDiff } from './contract/graph.mjs';
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const USAGE='Usage: npm run aicl -- validate|graph|plan|build|explain|impact persistent|session [output-or-id]; diff; verify output/path\n'+
 '       npm run aicl -- contract check|build|graph|explain|impact <dir>/r<N>.icc.json [out-or-node-id]; contract diff <from.icc.json> <to.icc.json>; contract verify <output/path>';
const [command,mode='persistent',arg]=process.argv.slice(2);
function bundle(mode){check(['persistent','session'].includes(mode),'CLI','mode must be persistent or session');return {icc:read(`examples/todo/${mode}.icc.json`),snapshot:read('examples/todo/snapshot.json'),envelope:read(`examples/todo/${mode}.approval.json`),trust:read('tests/fixtures/research-trust.json'),parent:mode==='session'?read('examples/todo/persistent.icc.json'):null};}
// aicl.contract/2 (PROPOSED, ADR-009): snapshot beside the contract, approval as rN.approval.json, parent found by content digest.
function contractBundle(file){
 check(typeof file==='string'&&file.endsWith('.icc.json')&&fs.existsSync(file),'CLI','expected an existing <dir>/r<N>.icc.json');
 const dir=path.dirname(file),icc=load(file),snapshot=load(path.join(dir,'snapshot.json'));
 const approvalPath=file.replace(/\.icc\.json$/,'.approval.json');
 const parent=icc.parent?fs.readdirSync(dir).filter(f=>f.endsWith('.icc.json')).map(f=>load(path.join(dir,f))).find(x=>digest(x)===icc.parent)??null:null;
 return {icc,snapshot,envelope:fs.existsSync(approvalPath)?load(approvalPath):null,parent,trust:read('tests/fixtures/research-trust.json')};
}
async function contract(sub,file,extra){
 if(sub==='verify')return verifyContractOutput(file,read('tests/fixtures/research-trust.json')).manifest;
 if(sub==='diff'){const a=contractBundle(file),b=contractBundle(extra);return contractDiff(compileContract(a.icc,a.snapshot,a.envelope,a.trust,a.parent).graph,compileContract(b.icc,b.snapshot,b.envelope,b.trust,b.parent).graph);}
 const b=contractBundle(file);
 if(sub==='check'){ // proposal check: no approval needed; all diagnostics at once
  const r=analyzeContract(b.icc,b.snapshot);
  if(!r.ok)process.exitCode=1;
  return {status:r.ok?'VALID':'INVALID',approved:false,diagnostics:r.diagnostics,modelCheck:r.modelCheck?.report??null};
 }
 if(sub==='build')return buildContract({...b,out:extra??`output/${b.icc.id.replace(/[^a-z0-9.-]/g,'-')}`}); // ids may contain ':' (not a portable path character)
 const c=compileContract(b.icc,b.snapshot,b.envelope,b.trust,b.parent);
 if(sub==='graph')return c.graph;
 if(sub==='explain')return explain(c.graph,extra);
 if(sub==='impact')return impact(c.graph,[extra]);
 throw Error(USAGE);
}
try{
 let result;
 if(command==='contract')result=await contract(...process.argv.slice(3));
 else{
  const b=command==='verify'?null:bundle(mode);
  if(command==='build'){let patch=null;if(b.parent)patch={base:digest(b.parent),next:digest(b.icc),parent:digest(b.parent),allowedChanges:'storage-lifetime-only',observation:'Approved storage lifetime change'};result=await build({...b,out:arg??'output/todo',patch});}
  else if(command==='verify')result=verifyOwned(mode,read('tests/fixtures/research-trust.json')).manifest;
  else if(command==='diff'){const a=bundle('persistent'),f=bundle('session');result=semanticDiff(compile(a.icc,a.snapshot,a.envelope,a.trust,a.parent).graph,compile(f.icc,f.snapshot,f.envelope,f.trust,f.parent).graph);}
  else {const c=compile(b.icc,b.snapshot,b.envelope,b.trust,b.parent);if(command==='validate')result={status:'VALID',icc:digest(b.icc)};else if(command==='graph')result=c.graph;else if(command==='plan')result=c.buildGraph;else if(command==='explain')result=explain(c.graph,arg);else if(command==='impact')result=impact(c.graph,[arg]);else throw Error(USAGE);}
 }
 console.log(JSON.stringify(result,null,2));
}catch(error){console.error(JSON.stringify({status:'FAILED',code:error.code??'ERROR',message:error.message,...(error.diagnostics?{diagnostics:error.diagnostics}:{})},null,error.diagnostics?2:0));process.exitCode=1;}
