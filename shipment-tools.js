import {normalize,splitQuantity,oneEdit,units} from './product-catalog.js';

export const locationKey = row => JSON.stringify([row.city,row.branch]);

// Only suggest close spellings. Never automatically merge a different name.
export function similarPairs(rows) {
  const names=new Map();
  for(const r of rows) for(const i of r.items||[]) if(!names.has(normalize(i.name))) names.set(normalize(i.name),i.name);
  const keys=[...names.keys()].sort();
  const pairs=[];
  for(let i=0;i<keys.length;i++) for(let j=i+1;j<keys.length;j++){
    const a=keys[i],b=keys[j];
    if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1) continue;
    if(JSON.stringify(a.match(/\d+/g)||[])!==JSON.stringify(b.match(/\d+/g)||[]))continue;
    if(oneEdit(a,b)) pairs.push({from:b,to:a,fromName:names.get(b),toName:names.get(a)});
  }
  return pairs;
}

function quantity(value) {
  let [amount,unit]=splitQuantity(value);
  if(!unit){
    const compact=/^(\d{1,15}(?:[,.]\d{1,6})?)\s*([^\d\s]+)$/.exec(String(value).trim());
    if(compact){const found=units.find(u=>normalize(u)===normalize(compact[2]));if(found){amount=compact[1];unit=found}}
  }
  if(!/^\d{1,15}(?:[,.]\d{1,6})?$/.test(amount))return null;
  const [whole,frac='']=amount.replace(',','.').split('.');
  const scaled=BigInt(whole)*1000000n+BigInt(frac.padEnd(6,'0'));
  return scaled>0n?{scaled,unit}:null;
}
function showQuantity(quantity,unit) {
  const whole=quantity/1000000n,frac=(quantity%1000000n).toString().padStart(6,'0').replace(/0+$/,'');
  return whole+(frac?','+frac:'')+(unit?' '+unit:'');
}
export function combineItems(rows,aliases=[]) {
  const allowed=new Set(similarPairs(rows).map(p=>JSON.stringify([p.from,p.to])));
  const mapping=new Map();
  for(const a of aliases) {
    if(!a||!allowed.has(JSON.stringify([a.from,a.to]))||mapping.has(a.from))throw Error('Benzer ürün eşleştirmesi geçersiz.');
    mapping.set(a.from,a.to);
  }
  if([...mapping.values()].some(v=>mapping.has(v)))throw Error('Her ürün için yalnızca bir doğrudan eşleştirme seçin.');
  const names=new Map();
  for(const r of rows)for(const i of r.items||[])if(!names.has(normalize(i.name)))names.set(normalize(i.name),i.name);
  const combined=new Map(),separate=[];
  for(const r of rows)for(const i of r.items||[]){
    const normalized=normalize(i.name),n=mapping.get(normalized)||normalized;
    const q=quantity(i.quantity);
    if(!q){separate.push({name:names.get(n),quantity:i.quantity});continue}
    const key=JSON.stringify([n,q.unit]);
    if(!combined.has(key))combined.set(key,{name:names.get(n),unit:q.unit,scaled:0n});
    combined.get(key).scaled+=q.scaled;
  }
  return [...combined.values()].map(i=>({name:i.name,quantity:showQuantity(i.scaled,i.unit)})).concat(separate)
    .sort((a,b)=>a.name.localeCompare(b.name,'tr'));
}

export function eligibleGroups(rows,{includePending=false,includePrepared=false}={}) {
  const groups=new Map();
  for(const row of rows) {
    if((row.status!=='approved'&&!(includePending&&row.status==='pending'))||(!includePrepared&&row.shipment_id))continue;
    const key=locationKey(row);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups.values()].filter(r=>new Set(r.map(row=>row.shipment_id||row.id)).size>1);
}
export function collapseMergedRows(rows,shipments) {
  const visible=new Set(rows.map(r=>r.id));
  const groups=(shipments||[]).filter(s=>s.sourceIds.length>1&&s.sourceIds.every(id=>visible.has(id)));
  const included=new Set(groups.flatMap(s=>s.sourceIds));
  return [...rows.filter(r=>!included.has(r.id)),...groups.map(s=>({...s,combined:true}))];
}
export function findShipment(ledger,id){return (ledger?.shipments||[]).find(s=>s.sourceIds.includes(id))}
export function applyShipment(row,ledger) {
  const s=findShipment(ledger,row.id);
  if(!s)return row;
  return {...row,status:s.status,updated_by:s.updated_by,updated_at:s.updated_at,
    ...(s.sourceIds.length>1?{shipment_id:s.id,shipment_count:s.sourceIds.length}:{})};
}
export function makeShipment(rows,aliases,stamp,status='approved'){
  if(rows.length<1||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>locationKey(r)!==locationKey(rows[0])||r.status!=='approved'||r.shipment_id))throw Error('Yalnızca aynı şubedeki sevkiyata çıkmamış onaylı talepler kullanılabilir.');
  return {...stamp,city:rows[0].city,branch:rows[0].branch,sourceIds:rows.map(r=>r.id),items:combineItems(rows,aliases),aliases,
    status,updated_by:stamp.created_by,updated_at:stamp.created_at};
}
