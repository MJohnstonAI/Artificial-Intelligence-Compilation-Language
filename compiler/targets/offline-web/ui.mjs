import {update} from './model.mjs';
import {load,save} from './storage.mjs';
const form=document.querySelector('#add-form'),input=document.querySelector('#todo-title'),list=document.querySelector('#todos'),status=document.querySelector('#status');
let todos=load();
function render(){
  list.replaceChildren();
  todos.forEach((todo,index)=>{
    const row=document.createElement('li'),label=document.createElement('label'),box=document.createElement('input'),text=document.createElement('span'),button=document.createElement('button');
    box.type='checkbox';box.checked=todo.done;text.textContent=todo.text;
    box.addEventListener('change',()=>act({type:'toggle',index}));
    label.append(box,text);button.type='button';button.textContent='Delete';button.setAttribute('aria-label',`Delete ${todo.text}`);button.addEventListener('click',()=>act({type:'delete',index}));row.append(label,button);list.append(row);
  });
}
function act(action){todos=update(todos,action);status.textContent=save(todos)?'Saved.':'Storage unavailable. Changes remain in this page only.';render();}
form.addEventListener('submit',event=>{event.preventDefault();act({type:'add',text:input.value});input.value='';input.focus();});
render();
