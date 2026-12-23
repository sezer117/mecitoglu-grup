import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

// Exercise the actual API with in-memory storage and identities; never touch production data.
const records=new Map();
let serial=0;
const mock={
  async get(path){const r=records.get(path);return r?{statusCode:200,stream:new Response(r.body).body,blob:{etag:r.etag}}:null},
  async put(path,body,opt){const current=records.get(path);if((current&&!opt.allowOverwrite)||(opt.ifMatch&&opt.ifMatch!==current?.etag))throw Error('412 precondition');records.set(path,{body,etag:String(++serial)});return {}},
  async list({prefix}){return {blobs:[...records.keys()].filter(path=>path.startsWith(prefix)).map(pathname=>({pathname})),hasMore:false}},
  actor:async req=>req.actor,
  hasBranch:(a,city,branch)=>a.role==='owner'||(a.city===city&&a.branch===branch),
  manage:async()=>true,publicAccounts:async()=>[],canView:()=>true,moduleKeys:['products'],canTender:()=>false,
  branches:async()=>[{city:'İzmir',branch:'Kemalpaşa',active:true},{city:'Bursa',branch:'Gürsu',active:true}],
  listFeedback:async()=>[],tenderHandler:()=>{}
};
globalThis.__smartShipmentApiMock=mock;
let src=await readFile(new URL('../api/operations.js',import.meta.url),'utf8');
src=src.replace(/import \{([^}]+)\} from ['"](?:\.\.\/lib\/[^'"]+|@vercel\/blob)['"];?/g,(_,names)=>'const {'+names+'}=globalThis.__smartShipmentApiMock;')
  .replace(/from ['"](\.\.\/[^'"]+)['"]/g,(_,path)=>'from '+JSON.stringify(new URL(path.replace(/^\.\.\//,'../'),import.meta.url).href));
const {default:handler}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const manager={role:'owner',username:'manager'};
const requester={role:'branch',operations:true,requestProducts:true,username:'worker',city:'İzmir',branch:'Kemalpaşa'};
const place={city:'İzmir',branch:'Kemalpaşa'};
async function call(actor,body,query={}){
  let status=200,json;
  const res={setHeader(){},status(s){status=s;return res},json(v){json=v;return res},end(){return res}};
  await handler({actor,method:body?'POST':'GET',query,body},res);
  return {status,json};
}
const req=(items,placeOverride=place)=>({action:'products',...placeOverride,items});

test('storage-backed API: learn, approve, group, dispatch, receive, reject duplicate and cross-branch merges',async()=>{
  for(const q of [10,5,5])assert.equal((await call(manager,req([{name:'Yeni Test İçecek',quantity:q+' Adet'}]))).status,201);
  assert.equal((await call(manager,req([{name:'Su',quantity:'2 Adet'}],{city:'Bursa',branch:'Gürsu'}))).status,201);
  const catalog=await call(requester,null,{catalog:'1'});
  assert.ok(catalog.json.catalog.some(p=>p.name==='Yeni Test İçecek'));
  let rows=(await call(manager)).json.products;assert.equal(rows.length,4);
  for(const r of rows)assert.equal((await call(manager,{action:'transition',id:r.id,status:'approved'})).status,200);
  const ids=rows.filter(r=>r.branch==='Kemalpaşa').map(r=>r.id);
  const cross=await call(manager,{action:'shipment-merge',...place,ids:rows.map(r=>r.id),aliases:[]});assert.equal(cross.status,404);
  assert.equal((await call(requester,{action:'shipment-merge',...place,ids,aliases:[]})).status,403);
  const merged=await call(manager,{action:'shipment-merge',...place,ids,aliases:[]});
  assert.equal(merged.status,200);assert.equal(merged.json.shipment.items[0].quantity,'20 Adet');
  const id=merged.json.shipment.id;
  assert.equal((await call(manager,{action:'shipment-merge',...place,ids,aliases:[]})).status,409);
  assert.equal((await call(manager,{action:'transition',id:ids[0],status:'dispatched'})).status,409);
  assert.equal((await call(manager,{action:'shipment-transition',...place,id,status:'dispatched'})).status,200);
  rows=(await call(requester)).json.products;assert.equal(rows.length,3);assert.ok(rows.every(r=>r.status==='dispatched'&&r.shipment_id===id));
  assert.equal((await call(requester,{action:'shipment-transition',...place,id,status:'received'})).status,200);
  rows=(await call(requester)).json.products;assert.ok(rows.every(r=>r.status==='received'));
  assert.equal((await call(manager)).json.shipments.length,1);
  assert.equal(rows.reduce((n,r)=>n+parseInt(r.items[0].quantity),0),20);
});
test('simultaneous overlap cannot save duplicate shipments',async()=>{
  records.clear();
  for(let i=0;i<3;i++)await call(manager,req([{name:'Test Su',quantity:'1 Koli'}]));
  const rows=(await call(manager)).json.products;
  for(const r of rows)await call(manager,{action:'transition',id:r.id,status:'approved'});
  const ids=rows.map(r=>r.id);
  const results=await Promise.all([
    call(manager,{action:'shipment-merge',...place,ids:ids.slice(0,2),aliases:[]}),
    call(manager,{action:'shipment-merge',...place,ids:ids.slice(1,3),aliases:[]})
  ]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await call(manager)).json.shipments.length,1);
});

test('new request can join an already prepared group, but only with every old source',async()=>{
  records.clear();
  for(let i=0;i<3;i++)await call(manager,req([{name:'Test Su',quantity:'1 Koli'}]));
  const rows=(await call(manager)).json.products;
  for(const r of rows)await call(manager,{action:'transition',id:r.id,status:'approved'});
  const ids=rows.map(r=>r.id);
  assert.equal((await call(manager,{action:'shipment-merge',...place,ids:ids.slice(0,2),aliases:[]})).status,200);
  assert.equal((await call(manager,{action:'shipment-merge',...place,ids:ids.slice(1,3),aliases:[]})).status,409);
  const merged=await call(manager,{action:'shipment-merge',...place,ids,aliases:[]});
  assert.equal(merged.status,200);
  assert.equal(merged.json.shipment.items[0].quantity,'3 Koli');
  assert.equal(merged.json.shipment.previousShipments.length,1);
  assert.equal((await call(manager)).json.shipments.length,1);
  assert.equal((await call(manager)).json.products.filter(r=>r.shipment_id===merged.json.shipment.id).length,3);
});
