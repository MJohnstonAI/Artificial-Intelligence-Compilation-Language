import test from 'node:test';
import assert from 'node:assert/strict';
import {update,decode} from './model.mjs';
test('create, toggle, delete preserve immutable state',()=>{const base=[];const a=update(base,{type:'add',text:'  Review contract  '});assert.deepEqual(base,[]);assert.equal(a[0].text,'Review contract');const b=update(a,{type:'toggle',index:0});assert.equal(b[0].done,true);assert.equal(a[0].done,false);assert.deepEqual(update(b,{type:'delete',index:0}),[]);});
test('invalid storage and inputs fail safely',()=>{for(const value of ['null','{}','broken','[{"text":1}]'])assert.deepEqual(decode(value),[]);assert.deepEqual(update([],{type:'add',text:' '}),[]);assert.throws(()=>update([],{type:'execute'}));});
