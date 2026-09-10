#!/usr/bin/env node
import fs from 'node:fs';
import { build, compile, verifyOwned } from './build.mjs';
import { explain,impact,semanticDiff } from './semantic.mjs';
import { digest, read, check } from './core.mjs';
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const [command,mode='persistent',arg]=process.argv.slice(2);
function bundle(mode){check(['persistent','session'].includes(mode),'CLI','mode must be persistent or session');return {icc:read(`examples/todo/${mode}.icc.json`),snapshot:read('examples/todo/snapshot.json'),envelope:read(`examples/todo/${mode}.approval.json`),trust:read('tests/fixtures/research-trust.json'),parent:mode==='session'?read('examples/todo/persistent.icc.json'):null};}
try{
 let result;const b=command==='verify'?null:bundle(mode);
 if(command==='build'){let patch=null;if(b.parent)patch={base:digest(b.parent),next:digest(b.icc),parent:digest(b.parent),allowedChanges:'storage-lifetime-only',observation:'Approved storage lifetime change'};result=await build({...b,out:arg??'output/todo',patch});}
 else if(command==='verify')result=verifyOwned(mode,read('tests/fixtures/research-trust.json')).manifest;
 else if(command==='diff'){const a=bundle('persistent'),f=bundle('session');result=semanticDiff(compile(a.icc,a.snapshot,a.envelope,a.trust,a.parent).graph,compile(f.icc,f.snapshot,f.envelope,f.trust,f.parent).graph);}
 else {const c=compile(b.icc,b.snapshot,b.envelope,b.trust,b.parent);if(command==='validate')result={status:'VALID',icc:digest(b.icc)};else if(command==='graph')result=c.graph;else if(command==='plan')result=c.buildGraph;else if(command==='explain')result=explain(c.graph,arg);else if(command==='impact')result=impact(c.graph,[arg]);else throw Error('Usage: npm run aicl -- validate|graph|plan|build|explain|impact persistent|session [output-or-id]; diff; verify output/path');}
 console.log(JSON.stringify(result,null,2));
}catch(error){console.error(JSON.stringify({status:'FAILED',code:error.code??'ERROR',message:error.message}));process.exitCode=1;}
