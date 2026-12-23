import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCatalog,findProducts} from '../product-catalog.js';
import {combineItems,similarPairs,eligibleGroups,makeShipment,applyShipment,findShipment,collapseMergedRows,mergeSourceRows,validateShipmentItems,sameShipmentItems} from '../shipment-tools.js';

const row=(id,items,branch='Kemalpaşa',status='approved')=>({id,city:'İzmir',branch,status,items,created_at:'2026-12-23T12:00:00Z',created_by:'test'});
const item=(name,quantity)=>({name,quantity});
const stamp={id:'shipment-1',created_at:'2026-12-23T13:00:00Z',created_by:'test-manager'};
const rows=[
  row('a',[item('Avşar Karadut','10 Adet'),item('Su 500 ml','24 Adet'),item('Oreo','5 Adet')]),
  row('b',[item(' avsar  karadut ','5 Adet'),item('Su 500 ml','12 Adet')]),
  row('c',[item('Avşar Karadut','5 Adet'),item('Oreo','10 Adet')])
];
test('Kemalpaşa: three requests become three consolidated lines',()=>{
  const actual=combineItems(rows);
  assert.deepEqual(actual,[item('Avşar Karadut','20 Adet'),item('Oreo','15 Adet'),item('Su 500 ml','36 Adet')]);
  assert.equal(rows[0].items[0].quantity,'10 Adet');
});
test('catalog dynamically learns new names from saved requests, including edited history',()=>{
  const catalog=buildCatalog([{...rows[0],learnedProducts:[item('Yeni Test Ürün','2 Koli')]},...rows.slice(1)],[]);
  assert.equal(catalog.filter(p=>p.name.toLowerCase().includes('karadut')).length,1);
  assert.equal(findProducts('yeni test',catalog)[0].unit,'Koli');
  assert.equal(findProducts('oreo',catalog)[0].name,'Oreo');
});
test('catalog overrides auto entry with administrator edits',()=>{
  const initial=buildCatalog([row('a',[item('Yeni Test Ürün','2 Koli')])],[],[]);
  const next=buildCatalog([row('a',[item('Yeni Test Ürün','2 Koli')])],[{at:'1',eventId:'2',product:{...initial[0],category:'Gıda',unit:'Paket'}}],[]);
  assert.equal(next.length,1); assert.equal(next[0].category,'Gıda'); assert.equal(next[0].unit,'Paket');
});
test('catalog has no 200-product limit',()=>{
  assert.equal(buildCatalog([row('a',Array.from({length:250},(_,i)=>item('Test '+i,'1 Adet')))],[],[]).length,250);
});
test('only same units are summed, size variants and unknown amounts stay separate',()=>{
  const actual=combineItems([row('a',[item('Su 500 ml','1,25 Koli'),item('Su 500 ml','2 Adet'),item('Su 1 L','3 Koli'),item('Su 500 ml','yarım koli')]),row('b',[item('Su 500 ml','2.5 Koli'),item('Su 500 ml','yarım koli')])]);
  assert.ok(actual.some(i=>i.quantity==='3,75 Koli'&&i.name==='Su 500 ml'));
  assert.ok(actual.some(i=>i.quantity==='2 Adet'));
  assert.ok(actual.some(i=>i.name==='Su 1 L'&&i.quantity==='3 Koli'));
  assert.equal(actual.filter(i=>i.quantity==='yarım koli').length,2);
});
test('similar spellings require explicit approval, different weights never suggested',()=>{
  const r=[row('a',[item('Çikolatali','1 Adet'),item('Oreo 100g','2 Adet')]),row('b',[item('ÇikolataLiX','2 Adet'),item('Oreo 110g','3 Adet')])];
  const pairs=similarPairs(r);
  assert.equal(pairs.length,1);
  assert.equal(combineItems(r).length,4);
  assert.equal(combineItems(r,[pairs[0]]).length,3);
  assert.throws(()=>combineItems(r,[{from:'oreo 110g',to:'oreo 100g'}]));
});
test('only approved, ungrouped requests for same branch qualify',()=>{
  const other=[row('d',[item('Su','1 Adet')],'Gürsu'),row('e',[],'Kemalpaşa','dispatched'),row('f',[],'Kemalpaşa','pending'),{...row('g',[]),shipment_id:'existing'}];
  assert.deepEqual(eligibleGroups([...rows,...other]).map(g=>g.map(r=>r.id)),[['a','b','c']]);
  assert.throws(()=>makeShipment([rows[0],other[0]],[],stamp));
  assert.throws(()=>makeShipment([rows[0],other[1]],[],stamp));
});
test('a combined shipment stays linked to originals through delivery',()=>{
  const shipment=makeShipment(rows,[],stamp);
  const ledger={shipments:[shipment]};
  assert.equal(findShipment(ledger,'b').id,stamp.id);
  assert.equal(applyShipment(rows[1],ledger).shipment_count,3);
  assert.equal(eligibleGroups(rows.map(r=>applyShipment(r,ledger))).length,0);
  shipment.status='dispatched';
  assert.equal(applyShipment(rows[0],ledger).status,'dispatched');
  shipment.status='received';
  assert.equal(applyShipment(rows[2],ledger).status,'received');
});

test('old requests without units sum without changing their units',()=>{
  assert.deepEqual(combineItems([row('a',[item('Su','2'),item('Su','1koli')]),row('b',[item('Su','3'),item('Su','2 Koli')])]),[item('Su','5'),item('Su','3 Koli')]);
});
test('pending requests can be suggested to an approving manager, and prepared group can accept new request',()=>{
  const ledger={shipments:[makeShipment(rows.slice(0,2),[],stamp)]};
  const combined=rows.slice(0,2).map(r=>applyShipment(r,ledger));
  assert.equal(eligibleGroups(combined,{includePrepared:true}).length,0);
  assert.equal(eligibleGroups([...combined,rows[2]],{includePrepared:true}).length,1);
  assert.equal(eligibleGroups([...combined,{...rows[2],status:'pending'}],{includePrepared:true,includePending:true}).length,1);
  assert.equal(collapseMergedRows(combined,ledger.shipments).length,1);
  assert.equal(collapseMergedRows([combined[0]],ledger.shipments).length,1);
});

test('manager can trim quantities, remove and add products with the original calculation retained',()=>{
  const shipment=makeShipment(rows,[],stamp,'approved',{editedItems:[item('Avşar Karadut','18 Adet'),item('Çay','2 Koli')]});
  assert.deepEqual(shipment.items,[item('Avşar Karadut','18 Adet'),item('Çay','2 Koli')]);
  assert.deepEqual(shipment.requestedItems,combineItems(rows));
  assert.equal(shipment.edited_by,'test-manager');
  assert.equal(rows[0].items[0].quantity,'10 Adet');
});
test('previously edited draft becomes the source for a newly expanded shipment',()=>{
  const earlier=makeShipment(rows.slice(0,2),[],stamp,'approved',{editedItems:[item('Avşar Karadut','12 Adet')]});
  const next=makeShipment(rows,[],{...stamp,id:'later'},'approved',{prepared:[earlier]});
  assert.ok(next.items.some(i=>i.name==='Avşar Karadut'&&i.quantity==='17 Adet'));
  assert.equal(next.items.find(i=>i.name==='Oreo').quantity,'10 Adet');
  assert.equal(mergeSourceRows(rows,[earlier]).length,2);
});
test('empty, negative and malformed edits are rejected',()=>{
  for(const items of [[],[item('','1 Adet')],[item('Su','')],[item('Su','-1 Adet')],[item('Su','0 Koli')]])assert.throws(()=>validateShipmentItems(items));
  assert.equal(sameShipmentItems([item('Su','2 Adet')],[item('Su','2 Koli')]),false);
});
