import test from 'node:test';import assert from 'node:assert/strict';import {validate,keys} from './validation.js';
test('valid survey',()=>assert.equal(validate({kind:'survey',city:'Adana',branch:'Kantin',...Object.fromEntries(keys.map(k=>[k,5]))}).ratings.overall,5));
test('invalid rating',()=>assert.equal(validate({kind:'survey',city:'Adana',branch:'Kantin',overall:6}),null));
test('complaint requires message',()=>assert.equal(validate({kind:'complaint',city:'Adana',branch:'Kantin'}),null));
test('valid anonymous suggestion',()=>assert.equal(validate({kind:'complaint',city:'Adana',branch:'Kantin',message:'Öneri'}).contact,''));
