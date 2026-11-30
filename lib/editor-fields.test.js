import test from 'node:test';import assert from 'node:assert/strict';import {validateSettings} from '../editor-fields.js';
test('accept existing site settings',()=>assert.deepEqual(validateSettings({heroTitle:'Yeni başlık',hideGallery:true,phone:'0539 876 19 08'}),{heroTitle:'Yeni başlık',hideGallery:true,phone:'0539 876 19 08'}));
test('reject invalid image and map URLs',()=>{assert.equal(validateSettings({heroPhoto:'https://invalid.example/img.jpg'}),null);assert.equal(validateSettings({map:'javascript:alert(1)'}),null)});
test('ignore unrecognized settings',()=>assert.deepEqual(validateSettings({unknown:'x'}),{}));
