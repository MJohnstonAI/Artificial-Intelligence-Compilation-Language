// Explicit development-only authority. Never imported by the compiler.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { canonical, digest } from '../compiler/core.mjs';
const dir = 'examples/todo'; fs.mkdirSync(dir,{recursive:true});
const write = (p,x) => fs.writeFileSync(p,JSON.stringify(x,null,2)+'\n');
const goals = ['goal.todos','goal.restored'];
const capabilities = ['todo.manage','storage.persistent','storage.session'];
const effects = ['effect.state','effect.persistent','effect.session'];
const snapshot = {version:'1',anchors:[
 ...goals.map(id=>({id,type:'Goal',meaning:id === 'goal.todos' ? 'Create, toggle and delete todos' : 'Restore todos after reload within permitted storage lifetime'})),
 ...capabilities.map(id=>({id,type:'Capability',meaning:id})),
 ...effects.map(id=>({id,type:'Effect',meaning:id})),
 {id:'policy.offline',type:'Policy',meaning:'No application-initiated network connections; local static document loading only'},
 {id:'state.todos',type:'State',meaning:'Todo collection'},
 {id:'data.todo',type:'Entity',meaning:'User-entered todo text and completion state'}]};
write(`${dir}/snapshot.json`,snapshot);
const icc = mode=>({profile:'aicl.offline-todo/1',id:'app.todo',revision:1,parent:null,snapshot:digest(snapshot),target:'web.offline',requirements:[
 {id:'req.todos',goal:'goal.todos',capability:'todo.manage',acceptance:'create-toggle-delete'},
 {id:'req.storage',goal:'goal.restored',capability:`storage.${mode}`,acceptance:'restore-on-reload'}],policies:{network:'deny',secrets:'deny',storage:mode}});
const a=icc('persistent'), f={...icc('session'),revision:2,parent:digest(a)};
let privateKey;
fs.mkdirSync('tests/fixtures',{recursive:true});
if(fs.existsSync('tests/fixtures/research-private.pem')) privateKey=fs.readFileSync('tests/fixtures/research-private.pem','utf8');
else {privateKey=crypto.generateKeyPairSync('ed25519').privateKey.export({format:'pem',type:'pkcs8'});fs.writeFileSync('tests/fixtures/research-private.pem',privateKey);}
const trust={authority:'fixture.research',scope:'research-build',publicKey:crypto.createPublicKey(privateKey).export({format:'pem',type:'spki'})};
write('tests/fixtures/research-trust.json',trust);
for(const [name,value] of [['persistent',a],['session',f]]) {
 const env={algorithm:'Ed25519',authority:trust.authority,scope:trust.scope,icc:digest(value),revision:value.revision,parent:value.parent,notBefore:1788998400,expires:2104531200};
 env.signature=crypto.sign(null,Buffer.from(canonical(env)),privateKey).toString('base64');
 write(`${dir}/${name}.icc.json`,value);write(`${dir}/${name}.approval.json`,env);
}
fs.mkdirSync('registry',{recursive:true});
write('registry/offline.json',{
 effects:effects.map((id,i)=>({id,kind:i===0?'state':'storage',lifetime:['none','persistent','session'][i],anchor:id})),
 capabilities:capabilities.map((id,i)=>({id,anchor:id,goal:goals[i===0?0:1],effects:[effects[i]],acceptance:i===0?'create-toggle-delete':'restore-on-reload'})),
 bindings:capabilities.map((capability,i)=>({id:`binding.${capability}`,capability,target:'web.offline',adapter:'offline-web/1',effects:[effects[i]],secretRefs:[]}))});
