import {actor,hasBranch,manage,publicAccounts} from '../lib/accounts.js';
import {branches} from '../lib/management.js';
import {listFeedback} from '../lib/db.js';
import {get,put,list} from '@vercel/blob';
import {randomUUID} from 'node:crypto';
const root=()=> 'operations/'+(process.env.VERCEL_ENV==='production'?'production':'preview')+'/';
const opt={access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/json',cacheControlMaxAge:60};
const read=async p=>{const f=await get(root()+p,{access:'private',useCache:false});if(!f||f.statusCode===404)return null;if(f.statusCode!==200||!f.stream)throw Error('storage');return new Response(f.stream).json()};
const write=(p,v)=>put(root()+p,JSON.stringify(v),opt);
async function all(prefix){const out=[];let cursor;do{const page=await list({prefix:root()+prefix,limit:100,cursor});for(let i=0;i<page.blobs.length;i+=15)out.push(...await Promise.all(page.blobs.slice(i,i+15).map(b=>read(b.pathname.slice(root().length)))));cursor=page.hasMore?page.cursor:undefined}while(cursor);return out.filter(Boolean)}
const str=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():null;
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const owner=a=>a.role==='owner';
const canRequest=a=>owner(a)||a.requestProducts===true;
const canApprove=a=>owner(a)||a.approveProducts===true;
const match=(a,r)=>hasBranch(a,r.city,r.branch);
const types=['products','personnel','audits','announcements'];
const stamps=a=>({id:randomUUID(),created_at:new Date().toISOString(),created_by:a.username});
const stateNames=['pending','approved','dispatched','received','rejected'];
async function state(r){for(const s of ['received','dispatched','decision']){const e=await read('product-events/'+r.id+'/'+s+'.json');if(e)return {...r,status:e.status,updated_at:e.at,updated_by:e.by}}return {...r,status:'pending'}}
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
try{const a=await actor(req);if(!a)return res.status(401).json({error:'Giriş gerekli'});if(!owner(a)&&!a.operations)return res.status(403).json({error:'İşletme paneli yetkiniz yok'});
const locations=(await branches()).filter(x=>x.active&&match(a,x)).map(({city,branch})=>({city,branch}));
if(req.method==='GET'){const [products,personnel,audits,announcements,feedback]=await Promise.all([...types.map(t=>all(t+'/')),listFeedback()]);
const visible=rs=>rs.filter(r=>match(a,r)).sort((a,b)=>b.created_at.localeCompare(a.created_at));
const alerts=visible(feedback.filter(r=>r.kind==='complaint'||Number(r.ratings?.overall)<=2)).map(({id,city,branch,created_at,status,kind,ratings})=>({id,city,branch,created_at,status,kind,overall:ratings?.overall??null}));
return res.json({username:a.username,owner:owner(a),canRequest:canRequest(a),canApprove:canApprove(a),locations,accounts:owner(a)?await publicAccounts():[],products:await Promise.all(visible(products).map(state)),personnel:visible(personnel),audits:visible(audits),announcements:announcements.filter(r=>r.global||match(a,r)).sort((a,b)=>b.created_at.localeCompare(a.created_at)),alerts})}
if(req.method!=='POST')return res.status(405).json({error:'method'});
const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
if(b.action==='account'){if(!owner(a))return res.status(403).json({error:'Yetkisiz'});return await manage('operations-account',b,a)?res.json({ok:true}):res.status(400).json({error:'Kullanıcı adı, şifre veya şube seçimi geçersiz'})}
if(b.action==='transition'){
if(!uuid(b.id)||!stateNames.includes(b.status))return res.status(400).json({error:'Geçersiz işlem'});
const r=await read('products/'+b.id+'.json');if(!r||!match(a,r))return res.status(404).json({error:'Kayıt bulunamadı'});
const prev=(await state(r)).status;let stage;
if(prev==='pending'&&['approved','rejected'].includes(b.status)&&canApprove(a))stage='decision';
if(prev==='approved'&&b.status==='dispatched'&&owner(a))stage='dispatched';
if(prev==='dispatched'&&b.status==='received'&&canRequest(a))stage='received';
if(!stage)return res.status(403).json({error:'Bu durum değişikliğine yetkiniz yok'});
try{await write('product-events/'+r.id+'/'+stage+'.json',{status:b.status,by:a.username,at:new Date().toISOString()})}catch(e){if(/exists|overwrite/i.test(String(e.message)))return res.status(409).json({error:'Talep daha önce işlendi, yenileyin'});throw e}
return res.json({ok:true})}
if(!types.includes(b.action))return res.status(400).json({error:'Geçersiz işlem'});
const global=b.action==='announcements'&&b.global===true;
if(!global&&!locations.some(x=>x.city===b.city&&x.branch===b.branch))return res.status(403).json({error:'Şube yetkiniz yok'});
if(b.action==='products'?!canRequest(a):!owner(a))return res.status(403).json({error:'İşlem yetkiniz yok'});
let data={...stamps(a),city:global?'':b.city,branch:global?'':b.branch};
if(b.action==='products'){if(!Array.isArray(b.items)||!b.items.length||b.items.length>100)return res.status(400).json({error:'Ürün listesi geçersiz'});const items=b.items.map(x=>({name:str(x?.name,150),quantity:str(x?.quantity,60)}));if(items.some(x=>!x.name||!x.quantity))return res.status(400).json({error:'Ürün ve miktar zorunlu'});data={...data,items}}
else{const title=str(b.title,150),note=str(b.note,2000);if(!title||!note)return res.status(400).json({error:'Başlık ve açıklama zorunlu'});data={...data,title,note,global}}
await write(b.action+'/'+data.id+'.json',data);return res.status(201).json({ok:true});
}catch(e){return res.status(503).json({error:'İşlem tamamlanamadı, tekrar deneyin'})}
}
