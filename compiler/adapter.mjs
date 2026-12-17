import fs from 'node:fs';
import { ROOT, check } from './core.mjs';
export const STATIC=['index.html','ui.mjs','style.css','model.mjs','model.test.mjs'];
export function emit(graph,plan,only=null){
  check(plan.icc===graph.icc,'ADAPTER','plan/graph identity');
  const binding=plan.bindings.find(b=>b.capability.startsWith('storage.'));
  check(binding && graph.nodes.some(n=>n.id===binding.id&&n.kind==='Binding'),'ADAPTER','missing graph binding');
  const mode=binding.capability.slice('storage.'.length);check(['persistent','session'].includes(mode),'ADAPTER','unsupported storage');
  const source=mode==='persistent'?'localStorage':'sessionStorage';
  const wanted=p=>!only||only.includes(p);
  const files=Object.fromEntries(STATIC.filter(wanted).map(p=>[p,fs.readFileSync(new URL(`compiler/targets/offline-web/${p}`,ROOT),'utf8')]));
  // Retention: in session mode a copy left in localStorage by an earlier persistent revision is purged on load.
  const purge=mode==='session'?'try{globalThis.localStorage.removeItem(key);}catch{}':'';
  if(wanted('storage.mjs'))files['storage.mjs']=`import {decode} from './model.mjs';\nconst key='aicl.todo.v1';\nexport const lifetime='${mode}';\nexport function load(){${purge}try{return decode(globalThis.${source}.getItem(key));}catch{return [];}}\nexport function save(todos){try{globalThis.${source}.setItem(key,JSON.stringify(todos));return true;}catch{return false;}}\n`;
  const purgeTest=mode==='session'?`\ntest('storage session purges a persistent copy',()=>{const removed=[];globalThis.localStorage={removeItem:k=>removed.push(k)};globalThis.sessionStorage={getItem:()=>null,setItem(){}};load();assert.deepEqual(removed,['aicl.todo.v1']);});`:'';
  if(wanted('storage.test.mjs'))files['storage.test.mjs']=`import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport {load,save,lifetime} from './storage.mjs';\ntest('storage ${mode} round trip and failure',()=>{let raw=null;const storage={getItem:()=>raw,setItem:(_,x)=>{raw=x;}};globalThis.${source}=storage;assert.equal(lifetime,'${mode}');assert.equal(save([{text:'Reload me',done:true}]),true);assert.deepEqual(load(),[{text:'Reload me',done:true}]);storage.setItem=()=>{throw Error('denied');};assert.equal(save([]),false);storage.getItem=()=>{throw Error('denied');};assert.deepEqual(load(),[]);});${purgeTest}\n`;
  if(wanted('package.json'))files['package.json']=JSON.stringify({name:'aicl-generated-offline-todo',private:true,type:'module',dependencies:{},scripts:{test:'node --test model.test.mjs storage.test.mjs'}},null,2)+'\n';
  return files;
}
