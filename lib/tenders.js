import {analyzePDF,analyzeDocumentPDF} from './tender-ai.js';
import {randomUUID,createHash} from 'node:crypto';
const kinds=["TS 13284","TS 9433","ISO 9001","ISO 22000","ISO 14001","ISO 45001","ISO 10002","ISO 27001","ISO 50001","ISO 22005","ISO 22301","ISO 37001","ISO 17025",'ISO','TSE','Ustalık','Vergi levhası','İmza beyannamesi / sirküleri','Kimlik','İkametgâh','Oda kayıt belgesi','İş deneyim belgesi','Ticaret sicil gazetesi','Vekâletname','Banka belgesi','Diğer'];
const initialParticipants=['Mustafa Tekin','Ferit Kurt','Medeni Söylemez','Şükran Akdağ','Tülin Turgutalp','Ayhan Turgutalp','Hüseyin Balcı','Mehmet Taşpınar','Lütfiye Ak','Sultan Ahmetoğulları'];
export function participantNames(rows,docs,tenders=[]){const names=new Map();for(const name of [...initialParticipants,...rows.map(r=>r.name),...docs.map(r=>r.holder),...tenders.map(r=>r.applicant)])if(typeof name==='string'&&name.trim()&&!names.has(norm(name)))names.set(norm(name),name.trim());return [...names.values()].sort((a,b)=>a.localeCompare(b,'tr'))}
const states=['Hazırlanıyor','Teklif verildi','Kazanıldı','Kaybedildi','İptal'];
const participationStates=['pending','entered','not-entered'];
export function participation(r){return ['Teklif verildi','Kazanıldı','Kaybedildi'].includes(r.status)?'entered':participationStates.includes(r.participation)?r.participation:'pending'}
export function dateEntry(r){return dateOK(r.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time||'')?'complete':'missing'}
const idOK=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const dateOK=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const norm=v=>String(v||'').normalize('NFKC').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g,' ');
function standardKey(value){const v=String(value||'').normalize('NFKC').toUpperCase().replace(/\bTSE\s*(?=\d)/g,'TS ');const iso=v.match(/\bISO\s*(?:\/IEC\s*)?(\d{4,5})\b/);if(iso)return 'ISO '+iso[1];const ts=v.match(/\b(?:TSE\s+)?TS\s*(\d{3,5})\b/);return ts?'TS '+ts[1]:''}
function sameDocument(req,doc){const key=standardKey(req);return key?key===standardKey(doc.kind)||key===standardKey(doc.name):norm(req)===norm(doc.name)}

export function documentDecision(x,holder){
const reasons=[],kind=standardKey(x.kind)||standardKey(x.name)||(kinds.includes(x.kind)?x.kind:'Diğer');
const name=standardKey(kind)||clean(x.name,150)||kind;
const issued=dateOK(x.issued)?x.issued:'',expiry=dateOK(x.expiry)?x.expiry:'';
const identity=v=>norm(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
if(!x.holder||identity(x.holder)!==identity(holder))reasons.push('Belgedeki kişi / firma adı seçilen kişiyle doğrulanamadı.');
if(x.uncertain||x.multiple||kind==='Diğer'||!x.name)reasons.push('Belge türü veya içeriği kesin belirlenemedi.');
if((x.issued&&!issued)||(x.expiry&&!expiry)||(issued&&expiry&&expiry<issued)||(x.indefinite&&expiry))reasons.push('Tarih bilgileri kontrol edilmeli.');
if((standardKey(kind)||['ISO','TSE','Ustalık'].includes(kind))&&!expiry&&!x.indefinite)reasons.push('Geçerlilik tarihi belirtilmemiş; süresiz olup olmadığını kontrol edin.');
return {fields:{kind,name,holder,number:['Kimlik','Vergi levhası','Banka belgesi','İkametgâh'].includes(kind)?'':clean(x.number,100),issued,expiry,note:'',indefinite:x.indefinite===true&&!expiry},reasons};
}
export const remaining=(expiry,today)=>dateOK(expiry)&&dateOK(today)?Math.round((Date.parse(expiry)-Date.parse(today))/86400000):null;
export function reminders(docs,today){return docs.filter(d=>!d.archived&&(['ISO','TSE','Ustalık'].includes(d.kind)||!!standardKey(d.kind))&&dateOK(d.expiry)).map(d=>({id:d.id,name:d.name,holder:d.holder,expiry:d.expiry,days:remaining(d.expiry,today)})).filter(d=>d.days!==null&&d.days<=30).sort((a,b)=>a.days-b.days)}
export function checklist(t,docs){return t.requirements.map(name=>{const matches=docs.filter(d=>!d.archived&&norm(d.holder)===norm(t.applicant)&&sameDocument(name,d));const candidates=matches.filter(d=>!d.expiry||!dateOK(t.date)||d.expiry>=t.date);return {name,status:candidates.length?'review':matches.length?'expired':'missing',documents:(candidates.length?candidates:matches).map(d=>({id:d.id,name:d.name,expiry:d.expiry,file:d.file}))}})}
const bad=(res,message)=>res.status(400).json({error:message});
const fail=res=>res.status(404).json({error:'Kayıt bulunamadı'});
const stamp=a=>({updated_by:a.username,updated_at:new Date().toISOString()});
function indexRequirements(x){return (Array.isArray(x)?x:[]).slice(0,200).map(r=>({name:clean(r?.name,150),condition:clean(r?.condition,300),page:Number.isInteger(r?.page)&&r.page>0&&r.page<10000?r.page:null})).filter(r=>r.name)}
const aiToken=req=>process.env.AI_GATEWAY_API_KEY||(typeof req.headers['x-vercel-oidc-token']==='string'?req.headers['x-vercel-oidc-token']:undefined)||process.env.VERCEL_OIDC_TOKEN;
function pdf(b){const f=b.pdf;if(!f||typeof f.data!=='string'||f.data.length>3733336||f.data.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(f.data))return null;const bytes=Buffer.from(f.data,'base64');if(bytes.length>2800000||bytes.subarray(0,5).toString()!=='%PDF-')return null;return {name:clean(f.name,160)||'belge.pdf',data:f.data}}
// Each bid mutation is an immutable private blob. Existing embedded bids remain readable.
const bidPrefix='tender-bid-events/',statePrefix='tender-state-events/';
function eventGroups(events){const groups=new Map();for(const e of events){if(!groups.has(e.tenderId))groups.set(e.tenderId,[]);groups.get(e.tenderId).push(e)}return groups}
export function mergeTenderState(tender, events) {
  const result = {...tender, files: [...(tender.files || [])]};
  for (const event of [...events].sort((a,b)=>String(a.at).localeCompare(String(b.at))||String(a.eventId).localeCompare(String(b.eventId)))) {
    if (event.tenderId !== tender.id) continue;
    Object.assign(result, event.fields);
    if (event.attachment) result.files.push(event.attachment);
    if (event.fileIndex) {
      const {id, ...index} = event.fileIndex;
      result.files = result.files.map(file=>file.id===id?{...file,...index}:file);
    }
  }
  return result;
}
export function effectiveTender(t,bids){const ours=bids.filter(b=>!b.archived&&b.kind==='ours');const won=ours.some(b=>b.status==='won');const entered=ours.some(b=>['submitted','won','lost','excluded'].includes(b.status));let status=t.status;if(status!=='İptal'&&won)status='Kazanıldı';else if(status==='Hazırlanıyor'&&entered)status='Teklif verildi';return {...t,status,participation:entered?'entered':participation({...t,status})}}
export function mergeBids(tender,events){
  const bids=new Map((Array.isArray(tender.bids)?tender.bids:[]).map(b=>[b.id,{...b}]));
  for(const e of [...events].sort((a,b)=>String(a.at).localeCompare(String(b.at))||String(a.eventId).localeCompare(String(b.eventId)))){
    if(e.tenderId!==tender.id||!idOK(e.bidId))continue;
    const old=bids.get(e.bidId);
    if(e.op==='add'&&!old)bids.set(e.bidId,{...e.fields,id:e.bidId});
    if(e.op==='edit'&&old&&!old.archived)bids.set(e.bidId,{...old,...e.fields});
    if(e.op==='remove'&&old)bids.set(e.bidId,{...old,...e.fields,archived:true});
  }
  return [...bids.values()];
}
export async function tenderHandler(req,res,a,b,s){
const {all,record,read,replace,write,day}=s,owner=a.role==='owner';
if(req.method==='GET'){
if(req.query?.tenderFile){if(!idOK(req.query.tenderFile))return fail(res);const f=await read('tender-files/'+req.query.tenderFile+'.json');if(!f)return fail(res);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',(req.query?.preview==='1'?'inline':'attachment')+'; filename="belge.pdf"');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Frame-Options','SAMEORIGIN');return res.send(Buffer.from(f.data,'base64'))}
const docs=await all('tender-docs/'),today=day(),alerts=reminders(docs,today);
if(req.query?.tenders==='summary')return res.json({today,reminders:alerts});
const stateGroups=eventGroups(await all(statePrefix));const tenders=(await all('tender-records/')).map(t=>mergeTenderState(t,stateGroups.get(t.id)||[])),participants=participantNames(await all('tender-participants/'),docs,tenders);
if(req.query?.tenders==='documents')return res.json({today,participants,docs:docs.filter(d=>owner||!d.archived),reminders:alerts});
const eventsByTender=eventGroups(await all(bidPrefix));
return res.json({today,participants,docs:docs.filter(d=>owner||!d.archived),tenders:tenders.filter(t=>owner||!t.archived).map(t=>{const bids=mergeBids(t,eventsByTender.get(t.id)||[]).filter(x=>!x.archived);return {...effectiveTender(t,bids),dateEntry:dateEntry(t),bids,checklist:checklist(t,docs)}}),reminders:alerts})
}
if(req.method!=='POST')return res.status(405).json({error:'Geçersiz yöntem'});
if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return bad(res,'JSON gerekli');
const lookup=async(prefix,id)=>idOK(id)?record(prefix+'/'+id+'.json'):null;
const saveState=async(id,fields,extra={})=>{const eventId=randomUUID();await write(statePrefix+id+'/'+eventId+'.json',{eventId,tenderId:id,at:new Date().toISOString(),fields:{...fields,...stamp(a)},...extra})};
const currentTender=async id=>{const row=await lookup('tender-records',id);return row?mergeTenderState(row.value,await all(statePrefix+id+'/')):null};
const storePDF=async f=>{const id=randomUUID();await write('tender-files/'+id+'.json',f);return {id,name:f.name}};
if(b.action==='tender-complete-batch'&&owner){
  if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>20||!b.ids.every(idOK))return bad(res,'Geçersiz ihale listesi');
  const completed=await Promise.all([...new Set(b.ids)].map(async id=>{
    const tender=await currentTender(id);
    if(!tender||tender.archived)return false;
    if(!tender.completed)await saveState(id,{completed:true});
    return true;
  }));
  return res.json({count:completed.filter(Boolean).length});
}
if(b.action==='tender-participant-add'){const name=clean(b.name,150);if(!name)return bad(res,'Katılımcı adı zorunlu');const names=participantNames(await all('tender-participants/'),await all('tender-docs/'),await all('tender-records/'));if(names.some(n=>norm(n)===norm(name)))return res.json({ok:true});await write('tender-participants/'+randomUUID()+'.json',{name,...stamp(a)});return res.status(201).json({ok:true})}
if(b.action==='tender-analyze'){const f=pdf(b);if(!f)return bad(res,'PDF geçersiz veya 2,8 MB sınırını aşıyor');try{return res.json({analysis:await analyzePDF(f,fetch,aiToken(req))})}catch(e){console.error('tender analysis failed',e?.name||'Error',e?.status||0);return res.status(502).json({error:e?.status?e.message:'PDF analizi tamamlanamadı; tekrar deneyin.'})}}
if(b.action==='tender-index-file'){
const old=await currentTender(b.id);if(!old||(!owner&&old.archived)||!idOK(b.fileId))return fail(res);
const file=old.files.find(f=>f.id===b.fileId);if(!file)return fail(res);
if(Array.isArray(file.requirementIndex))return res.json({ok:true,count:file.requirementIndex.length});
const raw=await read('tender-files/'+file.id+'.json'),f=pdf({pdf:raw});if(!f)return bad(res,'PDF okunamadı');
let analysis;try{analysis=await analyzePDF(f,fetch,aiToken(req))}catch(e){console.error('tender index failed',e?.name||'Error',e?.status||0);return res.status(502).json({error:e?.status?e.message:'Eski PDF analizi tamamlanamadı. Tekrar deneyin.'})}
const current=await currentTender(b.id);if(!current||(!owner&&current.archived)||!current.files.some(v=>v.id===file.id))return fail(res);
const requirementIndex=indexRequirements(analysis.requirements);await saveState(b.id,{}, {fileIndex:{id:file.id,requirementIndex,indexedAt:new Date().toISOString(),indexWarnings:(analysis.warnings||[]).slice(0,20).map(w=>clean(w,250))}});return res.json({ok:true,count:requirementIndex.length})
}
if(b.action==='tender-bid-save'||b.action==='tender-bid-remove'){
const old=await lookup('tender-records',b.id);if(!old||old.value.archived)return fail(res);const prefix=bidPrefix+b.id+'/';const bids=mergeBids({...old.value,id:b.id},await all(prefix));
const saveEvent=async(op,bidId,fields)=>{const eventId=randomUUID();await write(prefix+eventId+'.json',{eventId,tenderId:b.id,bidId,op,at:new Date().toISOString(),fields});};
if(b.action==='tender-bid-remove'){if(!owner)return res.status(403).json({error:'Sadece ana yönetici kaldırabilir'});if(!bids.some(x=>x.id===b.bidId&&!x.archived))return fail(res);await saveEvent('remove',b.bidId,stamp(a));return res.json({ok:true})}
const name=clean(b.name,150),kind=b.kind,period=b.period,status=b.status,currency=b.currency||'TRY',raw=typeof b.amount==='string'?b.amount.trim():'';
if(!name||!['ours','other'].includes(kind)||!['monthly','annual','total','unknown'].includes(period)||!['unknown','submitted','won','lost','excluded','withdrawn'].includes(status)||!['TRY','USD','EUR','GBP'].includes(currency)||(raw&&!/^\d{1,12}(\.\d{1,2})?$/.test(raw)))return bad(res,'Teklif bilgileri geçersiz');
const amountMinor=raw?Math.round(Number(raw)*100):null;if(amountMinor!==null&&(!Number.isSafeInteger(amountMinor)||amountMinor<=0))return bad(res,'Teklif tutarı pozitif olmalı');
const fields={name,kind,period,status,currency,amountMinor,round:clean(b.round,80),source:clean(b.source,300),note:clean(b.note,1000),...stamp(a)};
if(b.bidId){if(!bids.some(x=>x.id===b.bidId&&!x.archived))return fail(res);await saveEvent('edit',b.bidId,fields);return res.json({ok:true})}
if(bids.length>=300)return bad(res,'En fazla 300 teklif kaydı');const bidId=randomUUID();await saveEvent('add',bidId,{...fields,created_at:new Date().toISOString(),created_by:a.username});return res.status(201).json({ok:true})
}
if(b.action==='tender-participation'){if(!participationStates.includes(b.participation))return bad(res,'Geçersiz katılım durumu');const old=await lookup('tender-records',b.id);if(!old||old.value.archived)return fail(res);const current=mergeTenderState(old.value,await all(statePrefix+b.id+'/'));const bids=mergeBids(current,await all(bidPrefix+b.id+'/'));if(b.participation!=='entered'&&effectiveTender(current,bids).participation==='entered'&&effectiveTender({...current,participation:b.participation},bids).participation==='entered')return bad(res,'İhale sonucu veya bizim teklif kaydımız girildi durumunda. Önce ilgili sonucu düzeltin.');await saveState(b.id,{participation:b.participation});return res.json({ok:true})}
if(b.action==='tender-save'||(b.action==='tender-import'&&owner)){
const imported=b.action==='tender-import'&&owner;
const importKey=imported&&/^[a-f0-9]{64}$/.test(b.importKey||'')?b.importKey:'';
if(imported&&!importKey)return bad(res,'İlan dosyası kimliği geçersiz');
const title=clean(b.title,200),institution=clean(b.institution,200),city=clean(b.city,100),applicant=clean(b.applicant,150),date=b.date||'',time=clean(b.time,5),status=b.status;
if(!title||!institution||(!applicant&&!imported&&!b.id)||(date&&!dateOK(date))||!states.includes(status)||(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))||!Array.isArray(b.requirements)||b.requirements.length>200)return bad(res,'İhale bilgilerini ve belge listesini kontrol edin');
const requirements=[...new Set(b.requirements.map(v=>clean(v,150)).filter(Boolean))],fields={title,institution,city,applicant,date,time,status,requirements,note:clean(b.note,3000)};
if(b.id){const old=await lookup('tender-records',b.id);if(!old||old.value.archived)return fail(res);await saveState(b.id,{...fields,...(['Teklif verildi','Kazanıldı','Kaybedildi'].includes(status)?{participation:'entered'}:{})});return res.json({ok:true,id:b.id})}
const id=imported?[importKey.slice(0,8),importKey.slice(8,12),importKey.slice(12,16),importKey.slice(16,20),importKey.slice(20,32)].join('-'):randomUUID();
if(imported&&await lookup('tender-records',id))return res.json({ok:true,id,duplicate:true});
const initial=b.pdf?pdf(b):null;if(b.pdf&&!initial)return bad(res,'İhale PDF geçersiz');const files=initial?[{...await storePDF(initial),...stamp(a),...(Array.isArray(b.pdfRequirements)?{requirementIndex:indexRequirements(b.pdfRequirements),indexedAt:new Date().toISOString(),indexWarnings:(Array.isArray(b.pdfWarnings)?b.pdfWarnings:[]).slice(0,20).map(w=>clean(w,250))}:{})}]:[];await write('tender-records/'+id+'.json',{id,...fields,files,archived:false,created_by:a.username,created_at:new Date().toISOString(),...stamp(a)});return res.status(201).json({ok:true,id})
}
if(b.action==='tender-attach'){
const current=await currentTender(b.id),f=pdf(b);if(!current||current.archived)return fail(res);if(!f)return bad(res,'PDF geçersiz veya 2,8 MB sınırını aşıyor');if(current.files.length>=50)return bad(res,'En fazla 50 PDF eklenebilir');
const digest=createHash('sha256').update(f.data,'base64').digest('hex');
if(current.files.some(file=>file.sha256===digest))return res.json({ok:true,duplicate:true});
const file=await storePDF(f);
const index=Array.isArray(b.pdfRequirements)?{requirementIndex:indexRequirements(b.pdfRequirements),indexedAt:new Date().toISOString()}:{};
await saveState(b.id,{}, {attachment:{...file,...stamp(a),sha256:digest,...index}});return res.json({ok:true});
}
if(b.action==='tender-doc-auto'){
const holder=clean(b.holder,150),f=pdf(b);if(!holder||!f||b.consent!==true)return bad(res,'Kişi, PDF ve analiz onayı gereklidir');
const digest=createHash('sha256').update(Buffer.from(f.data,'base64')).digest('hex');
const existing=await all('tender-docs/');if(existing.some(v=>!v.archived&&norm(v.holder)===norm(holder)&&v.file?.sha256===digest))return res.json({ok:true,duplicate:true});
let x;try{x=await analyzeDocumentPDF(f,fetch,aiToken(req))}catch(e){console.error('document analysis failed',e?.name||'Error',e?.status||0);return res.status(502).json({error:e?.status?e.message:'Belge analizi tamamlanamadı. Elle kayıt yapabilir veya tekrar deneyebilirsiniz.'})}
const decision=documentDecision(x,holder);if(decision.reasons.length)return res.json({review:true,...decision});
const file={...await storePDF(f),sha256:digest};const id=randomUUID();await write('tender-docs/'+id+'.json',{id,...decision.fields,file,history:[],archived:false,created_by:a.username,created_at:new Date().toISOString(),...stamp(a)});return res.status(201).json({ok:true,id,name:decision.fields.name})
}
if(b.action==='tender-doc-save'){
const kind=clean(b.kind,100),name=clean(b.name,150)||standardKey(kind)||(!['ISO','TSE','Diğer'].includes(kind)?kind:''),holder=clean(b.holder,150),number=clean(b.number,150),issued=b.issued||'',expiry=b.expiry||'',f=pdf(b);
if(!holder)return bad(res,'Belge sahibi seçilmedi.');
if(!kinds.includes(kind)&&!standardKey(kind))return bad(res,'Belge türünü seçin.');
if(!name)return bad(res,'Belge adını girin (ISO/TSE için standart numarası dahil).');
if(issued&&!dateOK(issued))return bad(res,'Düzenlenme tarihi geçersiz.');
if(expiry&&!dateOK(expiry))return bad(res,'Geçerlilik tarihi geçersiz.');
if(issued&&expiry&&expiry<issued)return bad(res,'Geçerlilik bitişi düzenlenme tarihinden önce olamaz.');
if(!f)return bad(res,'PDF geçersiz veya 2,8 MB sınırını aşıyor. PDF dosyasını yeniden seçin.');
const old=b.id?await lookup('tender-docs',b.id):null;if(b.id&&(!old||old.value.archived))return fail(res);
const fields={kind,name,holder,number,issued,expiry,note:clean(b.note,1500)},file={...await storePDF(f),sha256:createHash('sha256').update(Buffer.from(f.data,'base64')).digest('hex')};
if(old){const r=old.value,{history,...previous}=r;await replace('tender-docs/'+b.id+'.json',{...r,...fields,file,history:[...(history||[]),previous],...stamp(a)},old.etag);return res.json({ok:true})}
const id=randomUUID();await write('tender-docs/'+id+'.json',{id,...fields,file,history:[],archived:false,created_by:a.username,created_at:new Date().toISOString(),...stamp(a)});return res.status(201).json({ok:true})
}
if(b.action==='tender-archive'){
if(!owner)return res.status(403).json({error:'Arşivleme sadece ana yöneticiye açıktır'});const prefix=b.type==='doc'?'tender-docs':b.type==='tender'?'tender-records':null;if(!prefix||typeof b.archived!=='boolean')return bad(res,'Geçersiz işlem');const old=await lookup(prefix,b.id);if(!old)return fail(res);await replace(prefix+'/'+b.id+'.json',{...old.value,archived:b.archived,...stamp(a)},old.etag);return res.json({ok:true})
}
return bad(res,'Geçersiz işlem');
}
