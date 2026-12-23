import {buildCatalog,normalize,units} from '../product-catalog.js';
import {applyShipment,findShipment,locationKey,makeShipment,mergeSourceRows,combineItems,sameShipmentItems} from '../shipment-tools.js';
import {actor,hasBranch,manage,publicAccounts,canView,moduleKeys,canTender} from '../lib/accounts.js';
import {branches} from '../lib/management.js';
import {listFeedback} from '../lib/db.js';
import {get,put,list} from '@vercel/blob';
import {randomUUID,createHash} from 'node:crypto';
import {tenderHandler} from '../lib/tenders.js';
const root=()=> 'operations/'+(process.env.VERCEL_ENV==='production'?'production':'preview')+'/';
const opt={access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/json',cacheControlMaxAge:60};
const record=async p=>{const f=await get(root()+p,{access:'private',useCache:false});if(!f||f.statusCode===404)return null;if(f.statusCode!==200||!f.stream)throw Error('storage');return {value:await new Response(f.stream).json(),etag:f.blob?.etag||f.etag}};
const read=async p=>(await record(p))?.value??null;
const replace=async(p,v,etag)=>{if(!etag)throw Error('missing etag');return put(root()+p,JSON.stringify(v),{...opt,allowOverwrite:true,ifMatch:etag})};
const write=(p,v)=>put(root()+p,JSON.stringify(v),opt);
async function all(prefix){const out=[];let cursor;do{const page=await list({prefix:root()+prefix,limit:100,cursor});for(let i=0;i<page.blobs.length;i+=15)out.push(...await Promise.all(page.blobs.slice(i,i+15).map(b=>read(b.pathname.slice(root().length)))));cursor=page.hasMore?page.cursor:undefined}while(cursor);return out.filter(Boolean)}
const str=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():null;
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const owner=a=>a.role==='owner';
const deputy=a=>a.role==='branch'&&a.deputy===true;
const reports=a=>owner(a)||deputy(a);
const canRequest=a=>owner(a)||a.requestProducts===true;
const canApprove=a=>owner(a)||a.approveProducts===true;
const canPersonnel=a=>owner(a)||a.editPersonnel===true;
const canAudits=a=>owner(a)||a.editAudits===true;
const personnelTypes=['İşe giriş','İşten ayrılış','Yıllık izin','Mazeret izni','Ücretsiz izin','Rapor / hastalık izni','Fazla mesai','Vardiya değişikliği'];
const auditTypes=['Günlük temizlik','Haftalık genel temizlik','Fiyat / etiket kontrolü','Son kullanma tarihi kontrolü','Genel hijyen denetimi'];
const dateOK=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const photoOK=v=>typeof v==='string'&&v.length<=1700000&&/^[A-Za-z0-9+/]+={0,2}$/.test(v)&&Buffer.from(v,'base64').subarray(0,3).equals(Buffer.from([255,216,255]));
const withoutPhoto=({photo,...r})=>({...r,hasPhoto:!!photo});
function activity(rows,accounts){
const latest=new Map();const add=(who,at,action,city,branch)=>{if(!who||!at||!Number.isFinite(Date.parse(at)))return;if(!latest.has(who)||latest.get(who).at<at)latest.set(who,{at,action,city,branch})};
for(const [kind,rs] of rows)for(const r of rs){add(r.created_by,r.created_at,kind+' kaydı',r.city,r.branch);add(r.updated_by,r.updated_at,kind+' güncellemesi',r.city,r.branch);for(const e of r.history||[])add(e.by,e.at,kind+' / '+(e.status||'güncelleme'),r.city,r.branch)}
return accounts.filter(a=>a.enabled).map(a=>({username:a.username,displayName:a.displayName||null,city:a.city,branch:a.branch,scopes:a.scopes,allBranches:a.allBranches,last:latest.get(a.username)||null}));
}
const match=(a,r)=>hasBranch(a,r.city,r.branch);
const types=['products','personnel','audits','announcements'];
const stamps=a=>({id:randomUUID(),created_at:new Date().toISOString(),created_by:a.username});
const stateNames=['pending','approved','dispatched','received','rejected'];
async function legacyState(r){
  const status=r.status||'pending';
  const stages={
    pending:['received','dispatched','decision'],
    approved:['received','dispatched'],
    dispatched:['received']
  };
  for(const stage of stages[status]||[]){
    const event=await read('product-events/'+r.id+'/'+stage+'.json');
    if(event)return {...r,status:event.status,updated_at:event.at,updated_by:event.by};
  }
  return {...r,status};
}
const shipmentPath=r=>'shipment-ledgers/'+createHash('sha256').update(locationKey(r)).digest('hex')+'.json';
async function state(r,ledger){
  const old=await legacyState(r);
  return applyShipment(old,ledger===undefined?await read(shipmentPath(r)):ledger);
}
async function saveLedger(path,recorded,shipments){
  const value={shipments};
  if(recorded)return replace(path,value,recorded.etag);
  try{return await write(path,value)}
  catch(error){if(await read(path))throw Error('shipment ledger conflict');throw error}
}
async function readCatalog() {
  const [records,changes,ledgers]=await Promise.all([all('products/'),all('catalog-events/'),all('shipment-ledgers/')]);
  const shipments=ledgers.flatMap(l=>l.shipments||[]).flatMap(s=>[...(s.previousShipments||[]),s]);
  return buildCatalog([...records,...shipments],changes);
}
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
try{const a=await actor(req);if(!a)return res.status(401).json({error:'Giriş gerekli'});if(!owner(a)&&!a.operations)return res.status(403).json({error:'İşletme paneli yetkiniz yok'});
const tenderBody=req.method==='POST'?(typeof req.body==='string'?JSON.parse(req.body):req.body||{}):{};
if(req.query?.tenders||req.query?.tenderFile||String(tenderBody.action||'').startsWith('tender-')){
if(!canTender(a))return res.status(403).json({error:'İhale ve evrak yetkiniz yok'});
return await tenderHandler(req,res,a,tenderBody,{all,record,read,replace,write,day});
}
if(req.method==='GET'&&req.query?.catalog){
  if(!canView(a,'products'))return res.status(403).json({error:'Ürün kataloğu yetkiniz yok'});
  return res.json({catalog:await readCatalog()});
}
if(req.method==='POST'&&tenderBody.action==='catalog-save'){
  if(!owner(a))return res.status(403).json({error:'Kataloğu yalnızca ana yönetici düzenleyebilir'});
  const {id,unit}=tenderBody;
  const name=str(tenderBody.name,150),category=str(tenderBody.category,80);
  if(!name||!category||!units.includes(unit))return res.status(400).json({error:'Ürün adı, kategori ve birim zorunludur'});
  const catalog=await readCatalog();
  if(id&&!catalog.some(product=>product.id===id))return res.status(404).json({error:'Katalog ürünü bulunamadı'});
  if(catalog.some(product=>product.id!==id&&normalize(product.name)===normalize(name)))return res.status(409).json({error:'Bu ürün adı zaten katalogda kayıtlı'});
  const product={id:id||randomUUID(),name,category,unit};
  const eventId=randomUUID();
  await write('catalog-events/'+eventId+'.json',{eventId,at:new Date().toISOString(),product});
  return res.json({product});
}
const locations=(await branches()).filter(x=>x.active&&match(a,x)).map(({city,branch})=>({city,branch}));
if(req.method==='GET'&&req.query?.photo){if(!canView(a,'audits')||!uuid(req.query.photo))return res.status(403).end();const r=await read('audits/'+req.query.photo+'.json');if(!r||!match(a,r)||!r.photo)return res.status(404).end();res.setHeader('Content-Type','image/jpeg');res.setHeader('Content-Disposition','inline');return res.send(Buffer.from(r.photo,'base64'))}
if(req.method==='GET'){const [products,personnel,audits,announcements,feedback]=await Promise.all([...types.map(t=>canView(a,t)?all(t+'/'):[]),reports(a)?listFeedback():[]]);
const visible=rs=>rs.filter(r=>match(a,r)).sort((a,b)=>b.created_at.localeCompare(a.created_at));
const scopedFeedback=visible(feedback);
const alerts=visible(feedback.filter(r=>r.kind==='complaint'||Number(r.ratings?.overall)<=2)).map(({id,city,branch,created_at,status,kind,ratings})=>({id,city,branch,created_at,status,kind,overall:ratings?.overall??null}));
const scopedProducts=visible(products);
const uniqueLocations=new Map(scopedProducts.map(r=>[locationKey(r),r]));
const ledgers=new Map(await Promise.all([...uniqueLocations].map(async ([k,r])=>[k,await read(shipmentPath(r))])));
const productRows=await Promise.all(scopedProducts.map(r=>state(r,ledgers.get(locationKey(r)))));
const shipments=[...ledgers.values()].flatMap(l=>l?.shipments||[]).filter(s=>s.sourceIds.length>1);
const accountRows=owner(a)?await publicAccounts():[];
return res.json({username:a.username,displayName:a.displayName||null,owner:owner(a),deputy:deputy(a),canReports:reports(a),canDispatch:reports(a),canRequest:canRequest(a),canApprove:canApprove(a),canPersonnel:canPersonnel(a),canAudits:canAudits(a),canTender:canTender(a),modules:moduleKeys.filter(m=>canView(a,m)),today:day(),locations,accounts:accountRows,activity:owner(a)?activity([['Ürün',productRows],['Personel',personnel],['Denetim',audits],['Duyuru',announcements]],accountRows):[],feedbackComments:reports(a)?scopedFeedback.map(({id,city,branch,created_at,kind,status,ratings,message})=>({id,city,branch,created_at,kind,status,ratings,message})):[],feedbackScores:reports(a)?scopedFeedback.filter(r=>r.kind==='survey').map(({city,branch,created_at,ratings})=>({city,branch,created_at,ratings})):[],products:productRows,shipments,personnel:visible(personnel),audits:visible(audits).map(withoutPhoto),announcements:announcements.filter(r=>r.global||match(a,r)).sort((a,b)=>b.created_at.localeCompare(a.created_at)),alerts})}
if(req.method!=='POST')return res.status(405).json({error:'method'});
const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
if(b.action==='account-disable'){if(!owner(a))return res.status(403).json({error:'Yetkisiz'});if(typeof b.username!=='string'||!b.username.trim())return res.status(400).json({error:'Kullanıcı adı geçersiz'});return await manage('branch-disable',b,a)?res.json({ok:true}):res.status(404).json({error:'Kullanıcı bulunamadı'})}
if(b.action==='account-tender-access'){if(!owner(a))return res.status(403).json({error:'Yetkisiz'});return await manage('tender-access',b,a)?res.json({ok:true}):res.status(400).json({error:'Yalnızca tanımlı yönetici yardımcısına yetki verilebilir'})}
if(b.action==='account'){if(!owner(a))return res.status(403).json({error:'Yetkisiz'});return await manage('operations-account',b,a)?res.json({ok:true}):res.status(400).json({error:'Kullanıcı adı, şifre veya şube seçimi geçersiz'})}
// The branch ledger is the single optimistic-lock boundary for merges and dispatches.
if(b.action==='shipment-merge'||b.action==='shipment-transition'){
  if(!canView(a,'products')||!match(a,b))return res.status(403).json({error:'Şube yetkiniz yok'});
  const merge=b.action==='shipment-merge';
  if(merge?!reports(a):b.status==='dispatched'?!reports(a):b.status==='received'?!canRequest(a):true)return res.status(403).json({error:'Sevkiyat işlem yetkiniz yok'});
  if(typeof b.city!=='string'||typeof b.branch!=='string')return res.status(400).json({error:'Şube geçersiz'});
  const path=shipmentPath(b),saved=await record(path),ledger=saved?.value||{shipments:[]};
  const shipments=ledger.shipments;
  if(merge){
    if(!Array.isArray(b.ids)||b.ids.length<2||b.ids.length>50||b.ids.some(id=>!uuid(id))||new Set(b.ids).size!==b.ids.length||!Array.isArray(b.aliases)||b.aliases.length>500)return res.status(400).json({error:'Geçersiz talep veya eşleştirme'});
    const raw=await Promise.all(b.ids.map(id=>read('products/'+id+'.json')));
    if(raw.some(r=>!r||!match(a,r)||locationKey(r)!==locationKey(b)))return res.status(404).json({error:'Talep bulunamadı'});
    const rows=await Promise.all(raw.map(r=>state(r,ledger)));
    if(rows.some(r=>r.status!=='approved'))return res.status(409).json({error:'Bazı talepler henüz onaylı değil veya sevkiyata çıktı. Listeyi yenileyin.'});
    const previous=[...new Map(rows.map(r=>findShipment(ledger,r.id)).filter(Boolean).map(s=>[s.id,s])).values()];
    if(previous.some(s=>s.status!=='approved'||s.sourceIds.some(id=>!b.ids.includes(id))))return res.status(409).json({error:'Hazırlanan birleşik listenin tamamını seçmeniz gerekiyor.'});
    const oldIds=new Set(previous.map(s=>s.id));
    if(new Set(rows.map(r=>r.shipment_id||r.id)).size<2)return res.status(409).json({error:'Bu talepler zaten tek sevkiyat listesinde birleşik.'});
    if(rows.reduce((n,r)=>n+r.items.length,0)>1500)return res.status(400).json({error:'En fazla 1500 ürün satırı birlikte birleştirilebilir.'});
    const effective=mergeSourceRows(rows,previous);
    if(effective.reduce((n,r)=>n+r.items.length,0)>1500)return res.status(400).json({error:'En fazla 1500 ürün satırı birlikte birleştirilebilir.'});
    let shipment;
    try{
      const draft=combineItems(effective,b.aliases);
      if((b.editedItems!==undefined||b.expectedDraft!==undefined)&&!sameShipmentItems(draft,b.expectedDraft))return res.status(409).json({error:'Talep miktarları veya birleşik liste değişti. Birleştirme ekranını yeniden açın.'});
      shipment=makeShipment(rows.map(({shipment_id,shipment_count,...r})=>r),b.aliases,stamps(a),'approved',{prepared:previous,editedItems:b.editedItems});
    }catch(e){return res.status(400).json({error:e.message})}
    if(previous.length)shipment.previousShipments=previous.flatMap(s=>[...(s.previousShipments||[]),{
      id:s.id,sourceIds:s.sourceIds,aliases:s.aliases||[],created_by:s.created_by,created_at:s.created_at,items:s.items,
      ...(s.requestedItems?{requestedItems:s.requestedItems,edited_by:s.edited_by,edited_at:s.edited_at}:{})
    }]);
    await saveLedger(path,saved,[...shipments.filter(s=>!oldIds.has(s.id)),shipment]);
    return res.json({ok:true,shipment});
  }
  const shipment=shipments.find(s=>s.id===b.id&&s.sourceIds.length>1);
  if(!shipment)return res.status(404).json({error:'Birleşik sevkiyat bulunamadı'});
  if(shipment.status===b.status)return res.json({ok:true});
  if(!((shipment.status==='approved'&&b.status==='dispatched')||(shipment.status==='dispatched'&&b.status==='received')))return res.status(409).json({error:'Sevkiyat durumu değişti. Listeyi yenileyin.'});
  await saveLedger(path,saved,shipments.map(s=>s.id===shipment.id?{...s,status:b.status,updated_by:a.username,updated_at:new Date().toISOString()}:s));
  return res.json({ok:true});
}
if(b.action==='transition'){
if(!uuid(b.id)||!stateNames.includes(b.status))return res.status(400).json({error:'Geçersiz işlem'});
const r=await read('products/'+b.id+'.json');if(!r||!match(a,r)||!canView(a,'products'))return res.status(404).json({error:'Kayıt bulunamadı'});
const shipmentLedgerPath=shipmentPath(r),shipmentRecord=await record(shipmentLedgerPath),ledger=shipmentRecord?.value||{shipments:[]};
const prev=(await state(r,ledger)).status;
const shipment=findShipment(ledger,r.id);
if(shipment?.sourceIds.length>1)return res.status(409).json({error:'Bu talep birleştirilmiş sevkiyata bağlı. Sevkiyat sekmesini kullanın.'});
if(b.status==='dispatched'&&reports(a)&&prev==='approved'){
  await saveLedger(shipmentLedgerPath,shipmentRecord,[...ledger.shipments,makeShipment([{...r,status:prev}],[],stamps(a),'dispatched')]);
  return res.json({ok:true});
}
if(b.status==='received'&&canRequest(a)&&prev==='dispatched'&&shipment){
  await saveLedger(shipmentLedgerPath,shipmentRecord,ledger.shipments.map(s=>s.id===shipment.id?{...s,status:'received',updated_by:a.username,updated_at:new Date().toISOString()}:s));
  return res.json({ok:true});
}
let stage;
if(['approved','rejected'].includes(b.status)&&canApprove(a)&&prev==='pending')stage='decision';

if(prev==='dispatched'&&b.status==='received'&&canRequest(a))stage='received';
if(!stage){
  const authorized=({approved:canApprove(a),rejected:canApprove(a),dispatched:reports(a),received:canRequest(a)})[b.status];
  if(!authorized)return res.status(403).json({error:'Bu durum değişikliğine yetkiniz yok'});
  if(prev===b.status)return res.json({ok:true});
  return res.status(409).json({error:'Talebin durumu değişti. Listeyi yenileyip tekrar deneyin.'});
}
const path='product-events/'+r.id+'/'+stage+'.json';
try{
  await write(path,{status:b.status,by:a.username,at:new Date().toISOString()});
}catch(error){
  // A concurrent decision or a retry after a lost response uses the same event path.
  const saved=await read(path);
  if(!saved)throw error;
  if(saved.status!==b.status)return res.status(409).json({error:'Bu talep için başka bir karar kaydedildi. Listeyi yenileyin.'});
}
return res.json({ok:true})}
if(!types.includes(b.action)||!canView(a,b.action))return res.status(400).json({error:'Geçersiz işlem'});
const global=b.action==='announcements'&&b.global===true;
if(!global&&!locations.some(x=>x.city===b.city&&x.branch===b.branch))return res.status(403).json({error:'Şube yetkiniz yok'});
if(b.action==='products'?!canRequest(a):b.action==='personnel'?!canPersonnel(a):b.action==='audits'?!canAudits(a):!owner(a))return res.status(403).json({error:'İşlem yetkiniz yok'});
let data={...stamps(a),city:global?'':b.city,branch:global?'':b.branch};let old=null,path=null;
if(b.id!==undefined){if(!uuid(b.id)||!['products','personnel','audits'].includes(b.action))return res.status(400).json({error:'Geçersiz kayıt'});path=b.action+'/'+b.id+'.json';old=await record(path);if(!old||!match(a,old.value)||old.value.city!==b.city||old.value.branch!==b.branch||(!owner(a)&&old.value.created_by!==a.username))return res.status(403).json({error:'Kayıt düzenleme yetkiniz yok'});if(b.action==='products'&&(await state(old.value)).status!=='pending')return res.status(409).json({error:'Onaylanmış veya sonuçlanmış talep değiştirilemez'});data={...old.value,updated_by:a.username,updated_at:new Date().toISOString(),history:[...(old.value.history||[]),{by:a.username,at:new Date().toISOString(),status:'güncelleme'}]}}
if(b.action==='products'){if(!Array.isArray(b.items)||!b.items.length||b.items.length>200)return res.status(400).json({error:'Ürün listesi 1 ile 200 ürün arasında olmalıdır'});const items=b.items.map(x=>({name:str(x?.name,150),quantity:str(x?.quantity,60)}));if(items.some(x=>!x.name||!x.quantity))return res.status(400).json({error:'Ürün ve miktar zorunlu'});const learned=new Map([...(old?.value.learnedProducts||[]),...(old?.value.items||[]),...items].map(i=>[normalize(i.name),i]));data={...data,items,learnedProducts:[...learned.values()],status:'pending'}}
else if(b.action==='personnel'){const name=str(b.name,150);if(!name||!personnelTypes.includes(b.category)||!dateOK(b.start)||!dateOK(b.end)||b.end<b.start)return res.status(400).json({error:'Personel ve tarih bilgilerini kontrol edin'});data={...data,title:name+' — '+b.category,name,category:b.category,start:b.start,end:b.end,note:typeof b.note==='string'?b.note.slice(0,2000):''}}
else if(b.action==='audits'){if(!auditTypes.includes(b.category)||!['Uygun','Eksiklik var'].includes(b.result)||!dateOK(b.date)||b.date>day())return res.status(400).json({error:'Denetim türü, tarih ve sonuç zorunlu'});const photo=b.photo||old?.value.photo;if(!photoOK(photo))return res.status(400).json({error:'Geçerli bir denetim fotoğrafı zorunlu'});const note=typeof b.note==='string'?b.note.trim().slice(0,2000):'';if(b.result==='Eksiklik var'&&!note)return res.status(400).json({error:'Eksiklik açıklaması zorunlu'});data={...data,title:b.category,category:b.category,date:b.date,result:b.result,note,photo}}
else{const title=str(b.title,150),note=str(b.note,2000);if(!title||!note)return res.status(400).json({error:'Başlık ve açıklama zorunlu'});data={...data,title,note,global}}
if(old)await replace(path,data,old.etag);else await write(b.action+'/'+data.id+'.json',data);return res.status(201).json({ok:true});
}catch(e){console.error('operations request failed',typeof e?.name==='string'?e.name:'Error',Number(e?.statusCode||e?.status)||0,/missing etag/i.test(String(e?.message))?'missing-etag':/precondition|etag mismatch|412/i.test(String(e?.message))?'conflict':/quota|limit|forbidden/i.test(String(e?.message))?'storage-limit':'other');if(/precondition|etag mismatch|412|shipment ledger conflict/i.test(String(e.message)))return res.status(409).json({error:'Kayıt değişti, yenileyip tekrar deneyin'});return res.status(503).json({error:'İşlem tamamlanamadı, tekrar deneyin'})}
}

