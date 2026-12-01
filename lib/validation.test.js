import test from 'node:test';import assert from 'node:assert/strict';import {validate,keys} from './validation.js';
test('valid survey',()=>assert.equal(validate({kind:'survey',city:'Adana',branch:'5 Ocak Devlet Hastanesi',message:'Memnunum',...Object.fromEntries(keys.map(k=>[k,5]))}).ratings.overall,5));
test('invalid rating',()=>assert.equal(validate({kind:'survey',city:'Adana',branch:'5 Ocak Devlet Hastanesi',overall:6}),null));
test('complaint requires message',()=>assert.equal(validate({kind:'complaint',city:'Adana',branch:'5 Ocak Devlet Hastanesi'}),null));
test('valid anonymous suggestion',()=>assert.equal(validate({kind:'complaint',city:'Adana',branch:'5 Ocak Devlet Hastanesi',message:'Öneri'}).contact,''));

test('invalid city and branch combination',()=>assert.equal(validate({kind:'complaint',city:'Bursa',branch:'5 Ocak Devlet Hastanesi',message:'Öneri'}),null));
test('location required',()=>assert.equal(validate({kind:'complaint',city:'Adana',branch:'',message:'Öneri'}),null));

test('survey requires comment',()=>assert.equal(validate({kind:'survey',city:'Adana',branch:'5 Ocak Devlet Hastanesi',...Object.fromEntries(keys.map(k=>[k,5]))}),null));
