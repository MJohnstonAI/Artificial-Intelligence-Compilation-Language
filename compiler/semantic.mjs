import { check, validate, unique, digest, read } from './core.mjs';
import { kinds } from '../tools/schema-source.mjs';
export function resolve(icc,snapshot,registry=read('registry/offline.json')) {
  validate('ICC',icc); validate('WKGSnapshot',snapshot); unique(snapshot.anchors,'anchors'); unique(icc.requirements,'requirements');
  check(digest(snapshot)===icc.snapshot,'SNAPSHOT_HASH','wrong snapshot');
  check(Object.keys(registry).sort().join(',')==='bindings,capabilities,effects','REGISTRY','closed registry');
  for(const [key,type] of [['effects','Effect'],['capabilities','CapabilityContract'],['bindings','CapabilityBinding']]) {registry[key].forEach(x=>validate(type,x));unique(registry[key],key);}
  const anchors=new Map(snapshot.anchors.map(a=>[a.id,a.type]));
  const anchor=(id,type)=>check(anchors.get(id)===type,'TYPE',`${id} must resolve to ${type}`);
  for(const c of registry.capabilities){anchor(c.anchor,'Capability');anchor(c.goal,'Goal');}
  for(const e of registry.effects)anchor(e.anchor,'Effect');
  const expected=['todo.manage',`storage.${icc.policies.storage}`].sort();
  check(icc.requirements.map(r=>r.capability).sort().join()===expected.join(),'CAPABILITY','profile requires exactly management and chosen storage');
  const selected=[];
  for(const r of icc.requirements){
    anchor(r.goal,'Goal'); const c=registry.capabilities.find(c=>c.id===r.capability);
    check(c && c.goal===r.goal && c.acceptance===r.acceptance,'CAPABILITY','requirement contract mismatch');
    const candidates=registry.bindings.filter(b=>b.capability===c.id && b.target===icc.target);
    check(candidates.length===1,'BINDING','exactly one reviewed binding required');const b=candidates[0];
    check([...b.effects].sort().join()===[...c.effects].sort().join(),'EFFECT','binding must preserve exact supported effects');
    for(const effect of b.effects){const e=registry.effects.find(e=>e.id===effect);check(e && e.kind!=='network','NETWORK','network prohibited');
      check(e.kind!=='storage'||e.lifetime===icc.policies.storage,'POLICY','storage lifetime violation');}
    // The profile has a deliberately finite reviewed mapping, not arbitrary plugin loading.
    check(b.id===`binding.${c.id}` && c.effects.length===1 && c.effects[0]===(c.id==='todo.manage'?'effect.state':`effect.${icc.policies.storage}`),'BINDING','unsupported reviewed mapping');
    selected.push(b);
  }
  return validate('BindingPlan',{icc:digest(icc),bindings:selected,grants:selected.map(b=>({id:`grant.${b.capability}`,binding:b.id,effects:b.effects,actor:'actor.browser',scope:'research-browser-origin'}))});
}
export function makeGraph(icc,snapshot,plan){
  const nodes=[],edges=[];
  const add=(id,kind,refs=[],anchor=null,label=id)=>{nodes.push({id,kind,refs,anchor,label});if(refs.length)edges.push({id:`edge.${id}`,relation:'depends_on',sources:[id],targets:refs});};
  add('icc','ProvenanceReference',[],null,digest(icc));
  add('target.web','Target',['icc']);add('policy.offline','Policy',['icc'],'policy.offline');
  add('constraint.network','Constraint',['policy.offline']);add('actor.browser','Actor',['target.web']);add('boundary.browser','TrustBoundary',['actor.browser']);
  add('data.todo','Data',['boundary.browser'],'data.todo');add('state.todos','State',['data.todo'],'state.todos');
  for(const r of icc.requirements){
    add(r.id,'Requirement',['icc'],r.goal,JSON.stringify(r));
    add(r.goal,'Goal',[r.id],r.goal);
    add(r.capability,'Capability',[r.goal],r.capability);
    const b=plan.bindings.find(b=>b.capability===r.capability);add(b.id,'Binding',[r.capability,'target.web']);
    for(const e of b.effects){add(e,'Effect',[b.id],e);add(`permission.${e}`,'Permission',[b.id,e]);}
  }
  const storage=`binding.storage.${icc.policies.storage}`;
  add('flow.storage','DataFlow',['state.todos',storage]);
  add('artifact.index.html','Artifact',['binding.todo.manage']);
  add('artifact.ui.mjs','Artifact',['binding.todo.manage']);add('artifact.style.css','Artifact',['binding.todo.manage']);
  add('artifact.model.mjs','Artifact',['binding.todo.manage']);
  add('artifact.model.test.mjs','Artifact',['binding.todo.manage']);add('artifact.package.json','Artifact',['binding.todo.manage']);
  add('artifact.storage.mjs','Artifact',[storage]);add('artifact.storage.test.mjs','Artifact',[storage]);
  add('test.behavior','Test',['binding.todo.manage']);add('test.storage','Test',[storage]);
  for(const id of ['semantic','source','unit','browser'])add(`proof.${id}`,'ProofObligation',id==='semantic'?['constraint.network',...plan.bindings.map(b=>b.id)]:['test.behavior','test.storage']);
  // Policy holds jointly over all selected capabilities, not a scheduling edge.
  edges.push({id:'joint.policy',relation:'jointly_requires',sources:['proof.semantic'],targets:['policy.offline',...plan.bindings.map(b=>b.id)]});
  const graph={version:'1',icc:digest(icc),snapshot:icc.snapshot,nodes,edges};validateGraph(graph,snapshot);return graph;
}
export function validateGraph(graph,snapshot){
  validate('SHG',graph); unique(graph.nodes,'nodes');unique(graph.edges,'edges');
  check(graph.snapshot===digest(snapshot),'SNAPSHOT_HASH','SHG snapshot mismatch');
  const ns=new Map(graph.nodes.map(n=>[n.id,n])); const anchors=new Map(snapshot.anchors.map(a=>[a.id,a.type]));
  const types={Requirement:'Goal',Goal:'Goal',Capability:'Capability',Effect:'Effect',Policy:'Policy',Data:'Entity',State:'State'};
  for(const n of graph.nodes){check(kinds.includes(n.kind),'TYPE','unknown node kind');if(types[n.kind])check(anchors.get(n.anchor)===types[n.kind],'TYPE',n.id);else check(n.anchor===null,'TYPE','internal node must not invent anchor');for(const r of n.refs)check(ns.has(r),'DANGLING',`${n.id} -> ${r}`);}
  for(const e of graph.edges){for(const x of [...e.sources,...e.targets])check(ns.has(x),'DANGLING',e.id);if(e.relation==='jointly_requires')check(new Set([...e.sources,...e.targets]).size>=3,'HYPEREDGE','joint edge needs >=3 participants');}
  // refs and binary dependency projection must agree, preventing hidden traversal edges.
  for(const n of graph.nodes){const targets=graph.edges.filter(e=>e.relation==='depends_on'&&e.sources.includes(n.id)).flatMap(e=>e.targets);check([...new Set(targets)].sort().join()===[...n.refs].sort().join(),'GRAPH','dependency projections differ');}
  return true;
}
export function explain(graph,id){const map=new Map(graph.nodes.map(n=>[n.id,n]));check(map.has(id),'UNKNOWN_ID',id);const visited=new Set();const visit=x=>{if(visited.has(x))return;visited.add(x);for(const r of map.get(x).refs)visit(r);};visit(id);return [...visited].map(x=>map.get(x));}
export function impact(graph,ids){const affected=new Set(ids);let change=true;while(change){change=false;for(const n of graph.nodes)if(!affected.has(n.id)&&n.refs.some(r=>affected.has(r))){affected.add(n.id);change=true;}for(const e of graph.edges.filter(e=>e.relation==='jointly_requires'))if(e.targets.some(x=>affected.has(x)))for(const x of e.sources)if(!affected.has(x)){affected.add(x);change=true;}}
return [...affected].sort();}
export function semanticDiff(a,b){
  const am=new Map(a.nodes.map(n=>[n.id,n])),bm=new Map(b.nodes.map(n=>[n.id,n]));
  const added=[...bm.keys()].filter(x=>!am.has(x)),removed=[...am.keys()].filter(x=>!bm.has(x));
  // ICC envelope changes do not invalidate every artifact; actual semantic dependencies do.
  const changed=[...bm.keys()].filter(x=>am.has(x)&&x!=='icc'&&digest(am.get(x))!==digest(bm.get(x)));
  return validate('SemanticDiff',{from:a.icc,to:b.icc,added:added.sort(),removed:removed.sort(),changed:changed.sort(),affected:[...new Set([...impact(a,[...removed,...changed]),...impact(b,[...added,...changed])])].sort()});
}
