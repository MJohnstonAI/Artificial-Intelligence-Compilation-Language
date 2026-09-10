export function decode(raw) {
  try { const value=JSON.parse(raw ?? '[]');
    return Array.isArray(value) && value.length <= 1000 && value.every(x => x && typeof x.text==='string' && x.text.length<=200 && typeof x.done==='boolean' && Object.keys(x).sort().join()==='done,text') ? value : [];
  } catch { return []; }
}
export function update(todos,action) {
  if(action.type==='add') { const text=String(action.text ?? '').trim();return text && text.length<=200 && todos.length<1000 ? [...todos,{text,done:false}] : todos; }
  if(action.type==='toggle')return todos.map((x,i)=>i===action.index?{...x,done:!x.done}:x);
  if(action.type==='delete')return todos.filter((_,i)=>i!==action.index);
  throw new Error('Unknown todo action');
}
